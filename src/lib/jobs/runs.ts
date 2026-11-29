import { ApifyError, isTerminalStatus } from "@/lib/apify/client";
import type { ApifyRun } from "@/lib/apify/client";
import { isActiveJob } from "@/lib/jobs/activity";
import { mapItems } from "@/lib/jobs/external";
import { RUN_DEADLINE_MS, SEARCH_KEEP_RESULTS, START_GRACE_MS } from "@/lib/jobs/limits";
import type { JobSource } from "@/lib/jobs/source";
import { NotReadyError } from "@/lib/jobs/store";
import type { ExternalJobRow, RunDeps, RunErrorCode, RunRow, RunView } from "@/lib/jobs/types";

/**
 * Advancing one `job_search_runs` row (PARALLEL_PLAN.md DEN-7, step 2): the page polls each run separately, and each
 * poll asks Apify for that run's status. When it has finished, the server reads the dataset, maps the items with
 * the site's own mapper, saves them in `external_jobs`, and marks the row done. A failed, timed-out or aborted run
 * becomes `failed` with a short fixed code. One site failing never touches another site's row.
 *
 * Pure of Next.js and the database: everything comes in through `deps`, so the tests run it with a fake store,
 * fake sources and a fake Apify.
 */

export type AdvanceResult =
  | { ok: true; run: RunView; jobs: ExternalJobRow[] }
  | { ok: false; reason: "not-found" | "not-ready" | "error" };

export function runView(row: RunRow, name: string): RunView {
  return { id: row.id, source: row.source, name, status: row.status, error: row.status === "failed" ? (row.error ?? "failed") : null };
}

/** For logs only: the kind of failure, never a message (messages can carry what was searched for). */
export function errorKind(err: unknown): string {
  if (err instanceof ApifyError) return `apify-${err.kind}${err.status ? `-${err.status}` : ""}`;
  // our own store's errors carry only the table action and the database code ("jobs store insertRun failed (23514)"), never data
  if (err instanceof Error && err.message.startsWith("jobs store ")) return err.message.slice(0, 80);
  return err instanceof Error ? err.name : "unknown";
}

/**
 * Advances (if it is still running) and returns one run of `userId`. A run that does not exist and a run that
 * belongs to somebody else look exactly the same: "not-found". Only the jobs of THIS run are returned.
 */
export async function advanceRun(deps: RunDeps, input: { runId: string; userId: string }): Promise<AdvanceResult> {
  try {
    const row = await deps.store.getRun(input.runId);
    if (!row || row.userId !== input.userId) return { ok: false, reason: "not-found" };
    const source = deps.sourceById(row.source);
    const current = row.status === "running" ? await progress(deps, row, source) : row;
    const jobs = current.status === "done" && current.resultIds.length > 0 ? await deps.store.getJobsByIds(current.resultIds.slice(0, 100)) : [];
    return { ok: true, run: runView(current, source?.name ?? row.source), jobs: jobs.filter(job => isActiveJob(job, deps.now())) };
  } catch (err) {
    if (err instanceof NotReadyError) return { ok: false, reason: "not-ready" };
    console.error("advanceRun failed:", errorKind(err));
    return { ok: false, reason: "error" };
  }
}

async function progress(deps: RunDeps, row: RunRow, source: JobSource | undefined): Promise<RunRow> {
  const now = deps.now();
  const nowIso = now.toISOString();
  const age = now.getTime() - Date.parse(row.startedAt);

  const fail = async (code: RunErrorCode): Promise<RunRow> => {
    const patch = { status: "failed" as const, error: code, finishedAt: nowIso };
    await deps.store.updateRun(row.id, patch, true);
    return { ...row, ...patch };
  };

  if (!source) return fail("failed"); // the site was removed from the registry
  if (!row.apifyRunId) return age > START_GRACE_MS ? fail("interrupted") : row; // still being started

  let run: ApifyRun | null = null;
  try {
    run = await deps.apify.getRun(row.apifyRunId);
  } catch {
    run = null; // Apify did not answer this time: try again on the next poll, until the deadline
  }
  if (!run || !isTerminalStatus(run.status)) return age > RUN_DEADLINE_MS ? fail("timeout") : row;

  if (run.status !== "SUCCEEDED") return fail(run.status === "TIMED-OUT" ? "timeout" : run.status === "ABORTED" ? "aborted" : "failed");
  if (!run.datasetId) return fail("failed");

  const isLink = row.url !== null;
  const keep = isLink ? 1 : SEARCH_KEEP_RESULTS;
  let items: unknown[];
  try {
    items = await deps.apify.getItems(run.datasetId, { limit: keep * 2 });
  } catch {
    return age > RUN_DEADLINE_MS ? fail("timeout") : row;
  }

  if (items.length === 0) {
    if (isLink) return fail("empty"); // the post is gone or the actor could not open it
    return finish(deps, row, [], nowIso); // a search that simply found nothing is a normal, cacheable result
  }
  const finishedAt = Date.parse(run.finishedAt ?? "");
  const fetchedAt = Number.isFinite(finishedAt) && finishedAt <= now.getTime() ? new Date(finishedAt) : now;
  const fetchedIso = fetchedAt.toISOString();
  const jobs = mapItems(source, items, keep * 2, fetchedAt);
  if (jobs.length === 0) return fail("unreadable");

  const active = jobs.filter(job => isActiveJob({ ...job, fetchedAt: fetchedIso }, now)).slice(0, keep);
  // Keep explicit closures and deadlines so an older saved search can't continue to serve the same offer.
  const observations = new Set([...active, ...jobs.filter(job => job.closed || job.validThrough)]);
  const saved = await deps.store.upsertJobs([...observations], fetchedIso);
  const idByUrl = new Map(saved.map((s) => [s.url, s.id]));
  const ids = active.flatMap(job => idByUrl.get(job.url) ?? []);
  if (isLink && ids.length === 0) return fail("empty");
  return finish(deps, row, ids, nowIso);
}

async function finish(deps: RunDeps, row: RunRow, ids: string[], nowIso: string): Promise<RunRow> {
  const patch = { status: "done" as const, resultIds: ids, error: null, finishedAt: nowIso };
  await deps.store.updateRun(row.id, patch, true);
  return { ...row, ...patch };
}
