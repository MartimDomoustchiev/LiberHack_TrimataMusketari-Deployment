import { checkJobAvailability, isActiveJob } from "@/lib/jobs/activity";
import { canonicalJobUrl } from "@/lib/jobs/external";
import {
  DAY_MS,
  LINK_CACHE_MS,
  LINK_TIMEOUT_SECS,
  JOB_RETENTION_DAYS,
  allowedStarts,
  countDistinctRuns,
  linkWithinLimit,
  remainingRuns,
  userMayImportLink,
} from "@/lib/jobs/limits";
import { errorKind } from "@/lib/jobs/runs";
import type { JobSource } from "@/lib/jobs/source";
import { NotReadyError, rethrowNotReady } from "@/lib/jobs/store";
import { MAX_LINK_LENGTH } from "@/lib/jobs/urls";
import type { ExternalJobRow, RunDeps, SourceDeps } from "@/lib/jobs/types";

/**
 * Link import (PARALLEL_PLAN.md DEN-6): paste a job link, the link's host picks the site, that site's actor reads
 * it. Only the site's own actor ever sees the link. Anything we can't read becomes "paste the job text instead".
 */

export type LinkParse =
  | { ok: true; url: string; source: JobSource; input: Record<string, unknown> }
  | { ok: false; reason: "empty" | "paste" };

/**
 * An unknown site, an http link, junk, a site that is switched off (`isSourceEnabled`, e.g. jobs.bg until the team opts in)
 * and a site whose actor can't open a single link (`urlInput` returns null) all give "paste": show
 * "Paste the job text instead". Only an empty box gives "empty".
 */
export function parseJobLink(raw: unknown, deps: SourceDeps): LinkParse {
  if (typeof raw !== "string" || !raw.trim()) return { ok: false, reason: "empty" };
  if (raw.length > MAX_LINK_LENGTH + 500) return { ok: false, reason: "paste" };
  const url = canonicalJobUrl(raw);
  if (!url) return { ok: false, reason: "paste" };
  const source = deps.sourceForUrl(url);
  if (!source || !deps.isSourceEnabled(source)) return { ok: false, reason: "paste" };
  let input: Record<string, unknown> | null;
  try {
    input = source.urlInput(url);
  } catch {
    input = null;
  }
  if (!input) return { ok: false, reason: "paste" };
  return { ok: true, url, source, input };
}

export type StartLinkResult =
  | { ok: true; kind: "ready"; jobId: string }
  | { ok: true; kind: "polling"; runId: string }
  | { ok: false; reason: "empty" | "paste" | "not-configured" | "limit" | "busy" | "not-ready" | "error" };

/**
 * Step 2 of the flow: a link that is already in `external_jobs` (under its own address, or under the one the actor gave
 * it the last time this link was read) and younger than 24 h is used directly (no Apify run);
 * otherwise one actor run is started with `urlInput(url)` and the page polls it. Either way the user gets their own
 * `job_search_runs` row pointing at the job: that row is what allows them to open it.
 */
export async function startLinkImport(deps: RunDeps, input: { userId: string; rawLink: unknown }): Promise<StartLinkResult> {
  const parsed = parseJobLink(input.rawLink, deps);
  if (!parsed.ok) return parsed;
  const { url, source } = parsed;
  const { userId } = input;

  try {
    const now = deps.now();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();
    const base = { userId, source: source.id, keyword: null, url, startedAt: nowIso } as const;

    const isFresh = (job: ExternalJobRow) =>
      nowMs - Date.parse(job.fetchedAt) < LINK_CACHE_MS && isActiveJob(job, now);
    let cached = await deps.store.getJobByUrl(url);
    if (!cached || !isFresh(cached)) {
      // the ad may be saved under another address than the pasted one (see `findDoneLinkRun`): look for an earlier read of THIS link
      const earlier = await deps.store.findDoneLinkRun(url, new Date(nowMs - LINK_CACHE_MS).toISOString());
      const earlierId = earlier?.resultIds[0];
      const [job] = earlierId ? await deps.store.getJobsByIds([earlierId]) : [];
      // the age that counts is the ad's own (`fetchedAt`), not the row's: reusing a row must not keep old data alive
      cached = job && isFresh(job) ? job : null;
    }
    if (cached) {
      // the person's own row is what lets them open the job; one is enough (a second paste must not add a row each time)
      if (!(await deps.store.userCanSeeJob(userId, cached.id))) {
        await deps.store.insertRun({ ...base, apifyRunId: null, status: "done", resultIds: [cached.id], error: null, finishedAt: nowIso });
      }
      return { ok: true, kind: "ready", jobId: cached.id };
    }

    if (deps.research) {
      if (!deps.research.configured()) return { ok: false, reason: "not-configured" };
      if (!(await deps.research.takeQuota())) return { ok: false, reason: "limit" };
      const jobs = await deps.research.find(url);
      const exact = jobs.filter(job => canonicalJobUrl(job.url) === url && isActiveJob({ ...job, fetchedAt: nowIso }, now));
      const { active, closed } = await checkJobAvailability(exact, deps.checkActive);
      const saved = await deps.store.upsertJobs([...closed, ...active], nowIso);
      const jobId = saved.find(job => job.url === active[0]?.url)?.id;
      if (!jobId) return { ok: false, reason: "paste" };
      await deps.store.insertRun({ ...base, apifyRunId: null, status: "done", resultIds: [jobId], error: null, finishedAt: nowIso });
      return { ok: true, kind: "ready", jobId };
    }
    if (!deps.apify.configured()) return { ok: false, reason: "not-configured" };
    const dayAgo = new Date(nowMs - DAY_MS).toISOString();
    const [linkStarts, apifyRunIds] = await Promise.all([deps.store.listLinkRunStarts(userId, dayAgo), deps.store.apifyRunIdsSince(dayAgo)]);
    if (!userMayImportLink(linkStarts.length)) return { ok: false, reason: "limit" };
    if (remainingRuns(deps.maxRunsPerDay, countDistinctRuns(apifyRunIds)) < 1) return { ok: false, reason: "busy" };

    const expiredBefore = new Date(nowMs - JOB_RETENTION_DAYS * DAY_MS).toISOString();
    await deps.store.deleteJobsFetchedBefore(expiredBefore).catch(rethrowNotReady);

    // the row first, then the run (see search.ts)
    const row = await deps.store.insertRun({ ...base, apifyRunId: null, status: "running", resultIds: [], error: null, finishedAt: null });
    // and look again with our own row counted: parallel requests must not all get through the checks above
    const [startsNow, commitments] = await Promise.all([deps.store.listLinkRunStarts(userId, dayAgo), deps.store.runCommitments(dayAgo)]);
    const refuse = async (reason: "limit" | "busy"): Promise<StartLinkResult> => {
      await deps.store.deleteRuns(userId, [row.id]).catch(rethrowNotReady);
      return { ok: false, reason };
    };
    if (!linkWithinLimit(startsNow, row.id)) return await refuse("limit");
    const allowed = allowedStarts(commitments, [row.id], deps.maxRunsPerDay, nowMs);
    if (!allowed.has(row.id)) return await refuse("busy");
    try {
      const run = await deps.apify.startRun(source.actor, parsed.input, { maxItems: 1, timeoutSecs: LINK_TIMEOUT_SECS });
      await deps.store.updateRun(row.id, { apifyRunId: run.id }, true);
    } catch (err) {
      if (err instanceof NotReadyError) throw err;
      console.error("link import: could not start a run:", source.id, errorKind(err));
      const patch = { status: "failed" as const, error: "start-failed", finishedAt: nowIso };
      await deps.store.updateRun(row.id, patch, true).catch(rethrowNotReady);
      return { ok: false, reason: "paste" };
    }
    return { ok: true, kind: "polling", runId: row.id };
  } catch (err) {
    if (err instanceof NotReadyError) return { ok: false, reason: "not-ready" };
    console.error("startLinkImport failed:", errorKind(err));
    return { ok: false, reason: "error" };
  }
}
