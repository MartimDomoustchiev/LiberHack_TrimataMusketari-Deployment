import { startResearchSearch } from "@/lib/jobs/research";
import { isUsableKeyword, normalizeKeyword } from "@/lib/jobs/keyword";
import {
  DAY_MS,
  JOB_RETENTION_DAYS,
  REUSE_WINDOW_MS,
  RUN_DEADLINE_MS,
  SEARCH_MAX_RESULTS,
  SEARCH_TIMEOUT_SECS,
  allowedStarts,
  countDistinctRuns,
  pickReusable,
  planSearch,
  reusedRunFields,
  searchWithinLimit,
  userMaySearch,
} from "@/lib/jobs/limits";
import { errorKind, runView } from "@/lib/jobs/runs";
import { NotReadyError, rethrowNotReady } from "@/lib/jobs/store";
import type { RunDeps, RunRow, RunView } from "@/lib/jobs/types";

/**
 * Starting a search (PARALLEL_PLAN.md DEN-7, step 1). One row per active site, all with the same start time:
 *  - a finished run for the same site and keyword from the last 6 hours (of ANY user) is reused: the new user's row
 *    points at the same results, so nobody pays twice and no Apify run is started;
 *  - otherwise a new Apify run is started, as long as the daily cap (APIFY_MAX_RUNS_PER_DAY) has room;
 *  - the rest is skipped and shows as "didn't answer".
 * Each row is saved BEFORE its run is started, so a run that costs money always has a row that can be polled, and if
 * the table is not ready nothing is ever started.
 * The limits are checked twice: once before (cheap refusal) and once AFTER the rows are saved, now including this
 * request's own rows, because two requests at the same moment would both see room in the first check. A request that
 * turns out to be over a limit gives its rows back and starts nothing (see `allowedStarts`, `searchWithinLimit`).
 * A second identical search while the first is still running follows that run instead of starting another.
 */

export type StartSearchResult =
  | { ok: true; runs: RunView[] }
  | { ok: false; reason: "not-configured" | "invalid" | "limit" | "busy" | "not-ready" | "error" };

export async function startSearch(deps: RunDeps, input: { userId: string; keyword: unknown }): Promise<StartSearchResult> {
  if (deps.research) return startResearchSearch(deps, input);
  const keyword = normalizeKeyword(input.keyword);
  if (!isUsableKeyword(keyword)) return { ok: false, reason: "invalid" };
  const sources = deps.sources();
  if (!deps.apify.configured() || sources.length === 0) return { ok: false, reason: "not-configured" };

  try {
    const now = deps.now();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();
    const dayAgo = new Date(nowMs - DAY_MS).toISOString();
    const reuseSince = new Date(nowMs - REUSE_WINDOW_MS).toISOString();
    const { userId } = input;

    const runningSince = new Date(nowMs - RUN_DEADLINE_MS).toISOString();
    const [startTimes, apifyRunIds, doneRuns, runningRuns] = await Promise.all([
      deps.store.searchStartTimes(userId, dayAgo),
      deps.store.apifyRunIdsSince(dayAgo),
      Promise.all(sources.map((s) => deps.store.findDoneRun(s.id, keyword, reuseSince))),
      Promise.all(sources.map((s) => deps.store.findRunningRun(s.id, keyword, runningSince))),
    ]);
    if (!userMaySearch(startTimes)) return { ok: false, reason: "limit" };

    const reusable = new Map<RunRow["source"], RunRow | null>();
    sources.forEach((s, i) => {
      const candidate = doneRuns[i];
      // a finished run of the last 6 h, else one that is still running (followed: same Apify run, no second payment)
      reusable.set(s.id, pickReusable(candidate ? [candidate] : [], { source: s.id, keyword, now: nowMs }) ?? runningRuns[i]);
    });
    const plans = planSearch({ sources, reusable, usedRuns: countDistinctRuns(apifyRunIds), cap: deps.maxRunsPerDay });
    if (plans.every((p) => p.action === "skip")) return { ok: false, reason: "busy" };

    // Cleanup also checks that ads can be saved before starting any paid runs.
    const expiredBefore = new Date(nowMs - JOB_RETENTION_DAYS * DAY_MS).toISOString();
    await deps.store.deleteJobsFetchedBefore(expiredBefore).catch(rethrowNotReady);

    // 1. every row first (a row that stays "running" without a run id is given up by the poll)
    // The original must sort before its followers even when both searches started in the same millisecond.
    const followedStarts = plans.flatMap(plan => plan.action === "reuse" && plan.from.status === "running"
      ? [Date.parse(plan.from.startedAt) + 1] : []);
    const startedAt = new Date(Math.max(nowMs, ...followedStarts)).toISOString();
    const rows = await Promise.all(
      plans.map((plan) => {
        const base = { userId, source: plan.source.id, keyword, url: null, startedAt };
        if (plan.action === "reuse") {
          if (plan.from.status === "running") {
            return deps.store.insertRun({ ...base, apifyRunId: plan.from.apifyRunId, status: "running", resultIds: [], error: null, finishedAt: null });
          }
          return deps.store.insertRun({ ...base, ...reusedRunFields(plan.from) });
        }
        if (plan.action === "skip") {
          return deps.store.insertRun({ ...base, apifyRunId: null, status: "failed", resultIds: [], error: "capped", finishedAt: nowIso });
        }
        return deps.store.insertRun({ ...base, apifyRunId: null, status: "running", resultIds: [], error: null, finishedAt: null });
      }),
    );

    // 1b. look again, now that our own rows count: parallel requests must not all get through the checks above
    const [timesNow, commitments] = await Promise.all([deps.store.searchStartTimes(userId, dayAgo), deps.store.runCommitments(dayAgo)]);
    const giveBack = () => deps.store.deleteRuns(userId, rows.map((r) => r.id)).catch(rethrowNotReady);
    if (!searchWithinLimit(timesNow, startedAt)) {
      await giveBack();
      return { ok: false, reason: "limit" };
    }
    const startIds = plans.flatMap((p, i) => (p.action === "start" ? [rows[i].id] : []));
    const allowed = allowedStarts(commitments, startIds, deps.maxRunsPerDay, nowMs);
    for (let i = 0; i < plans.length; i++) {
      if (plans[i].action !== "start" || allowed.has(rows[i].id)) continue;
      const patch = { status: "failed" as const, error: "capped", finishedAt: nowIso };
      await deps.store.updateRun(rows[i].id, patch, true).catch(rethrowNotReady);
      rows[i] = { ...rows[i], ...patch };
      plans[i] = { source: plans[i].source, action: "skip" };
    }
    if (plans.every((p) => p.action === "skip")) {
      await giveBack();
      return { ok: false, reason: "busy" };
    }

    // 2. then one Apify run per site that needs one, all at the same time
    await Promise.all(
      plans.map(async (plan, i) => {
        if (plan.action !== "start") return;
        const row = rows[i];
        try {
          const run = await deps.apify.startRun(plan.source.actor, plan.source.searchInput(keyword, SEARCH_MAX_RESULTS), {
            maxItems: SEARCH_MAX_RESULTS,
            timeoutSecs: SEARCH_TIMEOUT_SECS,
          });
          await deps.store.updateRun(row.id, { apifyRunId: run.id }, true);
          rows[i] = { ...row, apifyRunId: run.id };
        } catch (err) {
          if (err instanceof NotReadyError) throw err;
          console.error("job search: could not start a run:", plan.source.id, errorKind(err));
          const patch = { status: "failed" as const, error: "start-failed", finishedAt: nowIso };
          await deps.store.updateRun(row.id, patch, true).catch(rethrowNotReady);
          rows[i] = { ...row, ...patch };
        }
      }),
    );

    return { ok: true, runs: rows.map((row, i) => runView(row, plans[i].source.name)) };
  } catch (err) {
    if (err instanceof NotReadyError) return { ok: false, reason: "not-ready" };
    console.error("startSearch failed:", errorKind(err));
    return { ok: false, reason: "error" };
  }
}
