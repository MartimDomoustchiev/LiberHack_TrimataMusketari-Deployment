import type { ExternalSourceId } from "@/lib/jobs/types";
import type { RunRow, RunStatus } from "@/lib/jobs/types";

/**
 * Limits and the cache rule of the job search. All pure, so they are tested without a database or Apify
 * (PARALLEL_PLAN.md DEN-7: "10 new searches per user per day, a global cap on runs per day, a finished run of the
 * last 6 h is reused for everyone").
 */

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;
/** A finished run for the same source and keyword is shared by every user for this long. */
export const REUSE_WINDOW_MS = 6 * HOUR_MS;
/** A pasted link that is already in `external_jobs` and younger than this is used without a new run. */
export const LINK_CACHE_MS = 24 * HOUR_MS;
/** Job ads are deleted after this many days. */
export const JOB_RETENTION_DAYS = 30;

/** Each user: this many searches per rolling 24 hours. */
export const USER_SEARCHES_PER_DAY = 10;
/** Each user: this many pasted links per rolling 24 hours that really start an Apify run (cached links are free). */
export const USER_LINKS_PER_DAY = 20;
export const DEFAULT_MAX_RUNS_PER_DAY = 200;

/** Ads asked for per site and search (PARALLEL_PLAN.md DEN-7). */
export const SEARCH_MAX_RESULTS = 20;
/** Our own cap on what we keep from one search run, in case an actor returns more than it was asked for. */
export const SEARCH_KEEP_RESULTS = 30;
/** Apify stops a run by itself after this many seconds (passed to `startRun`). */
export const SEARCH_TIMEOUT_SECS = 150;
export const LINK_TIMEOUT_SECS = 120;
/** We stop waiting for a run after this long and show "didn't answer". */
export const RUN_DEADLINE_MS = 3 * 60_000;
/** A row that was inserted but never got its Apify run id (the server died in between) is given up after this long. */
export const START_GRACE_MS = 60_000;

/**
 * The shared daily cap on Apify runs. Demo mode: the cap is off, so "busy" never comes back and the env value
 * (`APIFY_MAX_RUNS_PER_DAY`, which was 8 in production) is ignored. Ten searches per user still apply.
 * The number is the largest the database's `take_apify_run` accepts (int4). Restore the env reading before the
 * real launch, or Apify spend is no longer capped by us.
 */
export const DEMO_NO_GLOBAL_CAP = 9_999_999;
export function maxRunsPerDay(): number {
  return DEMO_NO_GLOBAL_CAP;
}

/**
 * How many searches the user made in the last 24 hours. Every row of one search shares the same `started_at`
 * (one row per site), so the number of DIFFERENT start times is the number of searches. That stays right when the
 * set of active sites changes, which "rows divided by sites" would not. A search answered completely from the
 * shared cache still counts: the limit is about how often a person may search, not only about cost.
 */
export function searchesUsed(startTimes: string[]): number {
  const seen = new Set<number>();
  for (const iso of startTimes) {
    const t = Date.parse(iso);
    if (Number.isFinite(t)) seen.add(t);
  }
  return seen.size;
}

export function userMaySearch(startTimes: string[], limit = USER_SEARCHES_PER_DAY): boolean {
  return searchesUsed(startTimes) < limit;
}

export function userMayImportLink(linkRunsToday: number, limit = USER_LINKS_PER_DAY): boolean {
  return linkRunsToday < limit;
}

/** Runs started in the last 24 h across all users: DISTINCT Apify run ids, because a reused row copies the id. */
export function countDistinctRuns(apifyRunIds: (string | null | undefined)[]): number {
  return new Set(apifyRunIds.filter((id): id is string => typeof id === "string" && id.length > 0)).size;
}

export function remainingRuns(cap: number, used: number): number {
  return Math.max(0, cap - used);
}

// ------------------------------------------------------------------ the shared 6 h cache

/** Is this finished run still good for a new search of the same source and keyword? */
export function isReusable(run: RunRow, query: { source: ExternalSourceId; keyword: string; now: number }, windowMs = REUSE_WINDOW_MS): boolean {
  if (run.status !== "done") return false;
  if (run.source !== query.source || run.keyword !== query.keyword) return false;
  if (!run.finishedAt) return false;
  const finished = Date.parse(run.finishedAt);
  if (!Number.isFinite(finished)) return false;
  return query.now - finished < windowMs;
}

/** The newest reusable run among `candidates`, or null. */
export function pickReusable(candidates: RunRow[], query: { source: ExternalSourceId; keyword: string; now: number }, windowMs = REUSE_WINDOW_MS): RunRow | null {
  let best: RunRow | null = null;
  for (const run of candidates) {
    if (!isReusable(run, query, windowMs)) continue;
    if (!best || Date.parse(run.finishedAt!) > Date.parse(best.finishedAt!)) best = run;
  }
  return best;
}

/**
 * A reused row points at the same results as the run it copies. Its `finishedAt` is the age of the DATA, copied
 * from the original and never set to "now": otherwise every reuse would renew the 6 hours and the results would
 * never refresh.
 */
export function reusedRunFields(original: RunRow): Pick<RunRow, "apifyRunId" | "status" | "resultIds" | "error" | "finishedAt"> {
  return { apifyRunId: original.apifyRunId, status: "done", resultIds: [...original.resultIds], error: null, finishedAt: original.finishedAt };
}

// ------------------------------------------------------------------ the plan for one search

export type SourcePlan<S extends { id: ExternalSourceId }> =
  | { source: S; action: "reuse"; from: RunRow }
  | { source: S; action: "start" }
  | { source: S; action: "skip" };

/**
 * What to do for each site: reuse a finished run, start a new Apify run, or skip (the daily cap is used up).
 * Decision on the global cap: a search is NOT refused as a whole. Sites with a reusable run cost nothing and are
 * always served; new runs are started in site order only while the cap has room, and the remaining sites are
 * skipped (they show "didn't answer"). The caller refuses the whole search ("busy") only when nothing at all
 * can be served.
 */
export function planSearch<S extends { id: ExternalSourceId }>(opts: {
  sources: S[];
  reusable: Map<ExternalSourceId, RunRow | null>;
  usedRuns: number;
  cap: number;
}): SourcePlan<S>[] {
  let room = remainingRuns(opts.cap, opts.usedRuns);
  return opts.sources.map((source): SourcePlan<S> => {
    const from = opts.reusable.get(source.id) ?? null;
    if (from) return { source, action: "reuse", from };
    if (room > 0) {
      room -= 1;
      return { source, action: "start" };
    }
    return { source, action: "skip" };
  });
}

// ------------------------------------------------------------------ reserve first, then re-check (parallel requests)

/** The post-insert check may carry the database's decision instead of a legacy list of start times. */
export type DailyStarts<T> = T[] & { withinLimit?: boolean };
export type LinkStart = { id: string; startedAt: string };
export type RunCommitments = Commitment[] | { reservedStarts: ReadonlySet<string> };
export type ApifyRunKind = "job-search" | "job-link" | "linkedin-profile";

/**
 * The limits above are read BEFORE a row is written, so two requests at the same moment would both see room. The
 * callers therefore insert their rows first, read the numbers again (now including their own rows) and give up,
 * deleting their rows, when they are not inside the limit. Everyone who ranks themselves by the same order
 * (`started_at`, then `id`) is the best-effort fallback until the atomic Apify reservation is available.
 */

/** One `job_search_runs` row that is, or may be, using an Apify run: it has a run id, or it is still being started. */
export type Commitment = { id: string; apifyRunId: string | null; startedAt: string; status: RunStatus };

function byStartThenId(a: { id: string; startedAt: string }, b: { id: string; startedAt: string }): number {
  const d = Date.parse(a.startedAt) - Date.parse(b.startedAt);
  return d !== 0 && Number.isFinite(d) ? d : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Is the search that started at `myStartedAt` inside the user's limit? (`startTimes` already holds its own rows.) */
export function searchWithinLimit(startTimes: DailyStarts<string>, myStartedAt: string, limit = USER_SEARCHES_PER_DAY): boolean {
  if (startTimes.withinLimit !== undefined) return startTimes.withinLimit;
  const mine = Date.parse(myStartedAt);
  const earlier = new Set<number>();
  for (const iso of startTimes) {
    const t = Date.parse(iso);
    if (Number.isFinite(t) && t < mine) earlier.add(t);
  }
  return earlier.size < limit;
}

/** Is the link run `myId` inside the user's limit? (`starts` already holds it.) */
export function linkWithinLimit(starts: DailyStarts<LinkStart>, myId: string, limit = USER_LINKS_PER_DAY): boolean {
  if (starts.withinLimit !== undefined) return starts.withinLimit;
  const sorted = [...starts].sort(byStartThenId);
  const index = sorted.findIndex((s) => s.id === myId);
  return index !== -1 && index < limit;
}

/**
 * Which of my rows (`myIds`, all still without an Apify run id) may really start one under the global cap? Runs that
 * already have an id count once each; rows that are still being started (no id yet, younger than `START_GRACE_MS`)
 * queue up in (`started_at`, `id`) order, and a row is allowed only when everything before it still fits.
 */
export function allowedStarts(commitments: RunCommitments, myIds: string[], cap: number, nowMs: number): Set<string> {
  if ("reservedStarts" in commitments) return new Set(myIds.filter((id) => commitments.reservedStarts.has(id)));
  const used = countDistinctRuns(commitments.map((c) => c.apifyRunId));
  const pending = commitments
    .filter((c) => c.apifyRunId === null && c.status === "running" && nowMs - Date.parse(c.startedAt) <= START_GRACE_MS * 2)
    .sort(byStartThenId);
  const mine = new Set(myIds);
  const allowed = new Set<string>();
  pending.forEach((c, position) => {
    if (mine.has(c.id) && used + position < cap) allowed.add(c.id);
  });
  return allowed;
}
