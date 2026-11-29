import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { saysRemote } from "@/lib/jobs/activity";
import type { ExternalJob } from "@/lib/contracts";
import type { ExternalSourceId } from "@/lib/jobs/types";
import { isNotReady } from "@/lib/career/db";
import { jobToRow, patchToRow, rowToJob, rowToRun, runToRow, uniqueByUrl } from "@/lib/jobs/external";
import { maxRunsPerDay, USER_LINKS_PER_DAY, USER_SEARCHES_PER_DAY } from "@/lib/jobs/limits";
import type { ApifyRunKind, Commitment, DailyStarts, LinkStart, RunCommitments } from "@/lib/jobs/limits";
import { NotReadyError, type JobsStore } from "@/lib/jobs/store";
import type { ExternalJobRow, NewRun, RunPatch, RunRow } from "@/lib/jobs/types";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The real `JobsStore`: tables `job_search_runs` and `external_jobs` from PARALLEL_PLAN.md §3, written and read with
 * the service role (users can only read their own rows by RLS, and every write goes through server code).
 * Authorization is done by the callers (`advanceRun` checks `user_id`, `loadExternalJobPage` checks
 * `userCanSeeJob`), and every query that is about one user also filters on `user_id` itself.
 *
 * A missing table or column (the Day 0 migration is not applied yet) becomes `NotReadyError`; other database errors
 * become a plain Error carrying only the error code, never a message (messages can hold the data that was sent).
 */

type DbError = { code?: string | null } | null;

function check(error: DbError, what: string): void {
  if (!error) return;
  if (isNotReady(error)) throw new NotReadyError();
  throw new Error(`jobs store ${what} failed (${error.code ?? "unknown"})`);
}

const RUNS = "job_search_runs";
const JOBS = "external_jobs";
const MISSING_CAP_SCHEMA = new Set(["PGRST202", "42883", "PGRST205", "42P01"]);

/** A page of the shared external feed. Its callers have already authenticated a learner. */
export async function recentJobsForBoard(since: string, offset: number, size: number): Promise<{
  jobs: ExternalJobRow[]; more: boolean;
}> {
  const { data, error } = await createAdminClient().from(JOBS).select("*").gte("fetched_at", since)
    .order("posted_at", { ascending: false, nullsFirst: false }).order("fetched_at", { ascending: false }).order("id")
    .range(offset, offset + size - 1);
  check(error, "recentJobsForBoard");
  const rows = data ?? [];
  return { jobs: rows.map(rowToJob).filter((job): job is ExternalJobRow => job !== null), more: rows.length === size };
}

type CapResult = { allowed: true; starts: number } | { allowed: false; reason: "limit" | "busy" };

/** Null means the cap migration is unavailable. A failed or malformed reply must never permit a paid run. */
export async function takeApifyRun(db: SupabaseClient, input: {
  userId: string;
  kind: ApifyRunKind;
  perUserDay: number;
  runCount?: number;
  hasCachedResults?: boolean;
}): Promise<CapResult | null> {
  const { userId, kind, perUserDay, runCount = 1, hasCachedResults = false } = input;
  const { data, error } = await db.rpc("take_apify_run", {
    p_user: userId,
    p_kind: kind,
    p_per_user_day: perUserDay,
    p_global_day: maxRunsPerDay(),
    p_run_count: runCount,
    p_has_cached_results: hasCachedResults,
  });
  if (error) {
    if (MISSING_CAP_SCHEMA.has(error.code)) return null;
    throw new Error(`jobs store takeApifyRun failed (${error.code ?? "unknown"})`);
  }
  const result = Array.isArray(data) && data.length === 1 ? data[0] : null;
  if (result?.allowed === false && result.starts === 0 && (result.reason === "limit" || result.reason === "busy")) {
    return { allowed: false, reason: result.reason };
  }
  if (result?.allowed === true && result.reason === null && Number.isInteger(result.starts)
      && result.starts >= (hasCachedResults ? 0 : 1) && result.starts <= runCount) {
    return { allowed: true, starts: result.starts };
  }
  throw new Error("jobs store takeApifyRun returned no usable decision");
}

type JobReservation = { withinLimit: boolean; reservedStarts: ReadonlySet<string> };
type PendingBatch = {
  userId: string;
  kind: "job-search" | "job-link";
  rows: Promise<RunRow>[];
  reservation?: Promise<JobReservation | null>;
};

export function supabaseJobsStore(): JobsStore {
  const db = createAdminClient();
  // A store belongs to one request. Its two post-insert limit checks share one atomic reservation for the new rows.
  let pending: PendingBatch | undefined;

  async function reserveBatch(batch: PendingBatch): Promise<JobReservation | null> {
    const rows = await Promise.all(batch.rows);
    const newRuns = rows.filter((row) => row.status === "running" && row.apifyRunId === null);
    const hasCachedResults = rows.some((row) => row.status === "done" || row.apifyRunId !== null);
    const result = await takeApifyRun(db, {
      userId: batch.userId,
      kind: batch.kind,
      perUserDay: batch.kind === "job-search" ? USER_SEARCHES_PER_DAY : USER_LINKS_PER_DAY,
      runCount: newRuns.length,
      hasCachedResults,
    });
    if (!result) return null;
    if (!result.allowed) return { withinLimit: result.reason !== "limit", reservedStarts: new Set() };
    return { withinLimit: true, reservedStarts: new Set(newRuns.slice(0, result.starts).map((row) => row.id)) };
  }

  function reserve(batch: PendingBatch): Promise<JobReservation | null> {
    return batch.reservation ??= reserveBatch(batch);
  }

  async function insertRun(run: NewRun): Promise<RunRow> {
    const { data, error } = await db.from(RUNS).insert(runToRow(run)).select("*").single();
    check(error, "insertRun");
    const row = rowToRun(data);
    if (!row) throw new Error("jobs store insertRun returned no usable row");
    return row;
  }

  return {
    async searchStartTimes(userId: string, sinceIso: string): Promise<DailyStarts<string>> {
      if (pending?.kind === "job-search" && pending.userId === userId) {
        const result = await reserve(pending);
        if (result) return Object.assign([], { withinLimit: result.withinLimit });
      }
      const { data, error } = await db.from(RUNS).select("started_at").eq("user_id", userId).not("keyword", "is", null).gte("started_at", sinceIso).limit(500);
      check(error, "searchStartTimes");
      return (data ?? []).map((r) => r.started_at).filter((v): v is string => typeof v === "string");
    },

    async countLinkRuns(userId: string, sinceIso: string): Promise<number> {
      const { count, error } = await db
        .from(RUNS)
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .not("url", "is", null)
        .not("apify_run_id", "is", null)
        .gte("started_at", sinceIso);
      check(error, "countLinkRuns");
      return count ?? 0;
    },

    async apifyRunIdsSince(sinceIso: string): Promise<string[]> {
      const { data, error } = await db.from(RUNS).select("apify_run_id").not("apify_run_id", "is", null).gte("started_at", sinceIso).limit(5000);
      check(error, "apifyRunIdsSince");
      return (data ?? []).map((r) => r.apify_run_id).filter((v): v is string => typeof v === "string");
    },

    async findDoneRun(source: ExternalSourceId, keyword: string, sinceIso: string): Promise<RunRow | null> {
      const { data, error } = await db
        .from(RUNS)
        .select("*")
        .eq("source", source)
        .eq("keyword", keyword)
        .eq("status", "done")
        .gte("finished_at", sinceIso)
        .order("finished_at", { ascending: false })
        .limit(1);
      check(error, "findDoneRun");
      return rowToRun(data?.[0]);
    },

    async findDoneLinkRun(url: string, sinceIso: string): Promise<RunRow | null> {
      const { data, error } = await db
        .from(RUNS)
        .select("*")
        .eq("url", url)
        .eq("status", "done")
        .gte("finished_at", sinceIso)
        .order("finished_at", { ascending: false })
        .limit(1);
      check(error, "findDoneLinkRun");
      return rowToRun(data?.[0]);
    },

    async findRunningRun(source: ExternalSourceId, keyword: string, sinceIso: string): Promise<RunRow | null> {
      const { data, error } = await db
        .from(RUNS)
        .select("*")
        .eq("source", source)
        .eq("keyword", keyword)
        .eq("status", "running")
        .not("apify_run_id", "is", null)
        .gte("started_at", sinceIso)
        .order("started_at", { ascending: false })
        .limit(1);
      check(error, "findRunningRun");
      return rowToRun(data?.[0]);
    },

    async runCommitments(sinceIso: string): Promise<RunCommitments> {
      if (pending) {
        const result = await reserve(pending);
        if (result) return { reservedStarts: result.reservedStarts };
      }
      const { data, error } = await db
        .from(RUNS)
        .select("id, apify_run_id, started_at, status")
        .gte("started_at", sinceIso)
        .or("apify_run_id.not.is.null,status.eq.running")
        .limit(5000);
      check(error, "runCommitments");
      const out: Commitment[] = [];
      for (const r of data ?? []) {
        if (typeof r.id !== "string" || typeof r.started_at !== "string") continue;
        const status = r.status === "done" || r.status === "failed" ? r.status : "running";
        out.push({ id: r.id, apifyRunId: typeof r.apify_run_id === "string" ? r.apify_run_id : null, startedAt: r.started_at, status });
      }
      return out;
    },

    async listLinkRunStarts(userId: string, sinceIso: string): Promise<DailyStarts<LinkStart>> {
      if (pending?.kind === "job-link" && pending.userId === userId) {
        const result = await reserve(pending);
        if (result) return Object.assign([], { withinLimit: result.withinLimit });
      }
      const { data, error } = await db
        .from(RUNS)
        .select("id, started_at")
        .eq("user_id", userId)
        .not("url", "is", null)
        .gte("started_at", sinceIso)
        .or("apify_run_id.not.is.null,status.eq.running")
        .limit(500);
      check(error, "listLinkRunStarts");
      return (data ?? []).filter((r): r is { id: string; started_at: string } => typeof r.id === "string" && typeof r.started_at === "string").map((r) => ({ id: r.id, startedAt: r.started_at }));
    },

    async deleteRuns(userId: string, ids: string[]): Promise<void> {
      if (ids.length === 0) return;
      const { error } = await db.from(RUNS).delete().eq("user_id", userId).in("id", ids);
      check(error, "deleteRuns");
    },

    insertRun(run: NewRun): Promise<RunRow> {
      const row = insertRun(run);
      if (run.keyword !== null || (run.status === "running" && run.apifyRunId === null)) {
        const kind = run.keyword !== null ? "job-search" : "job-link";
        pending ??= { userId: run.userId, kind, rows: [] };
        // Keep source priority even if the inserts finish in a different order.
        pending.rows.push(row);
      }
      return row;
    },

    async getRun(id: string): Promise<RunRow | null> {
      const { data, error } = await db.from(RUNS).select("*").eq("id", id).maybeSingle();
      check(error, "getRun");
      return rowToRun(data);
    },

    async updateRun(id: string, patch: RunPatch, onlyIfRunning: boolean): Promise<void> {
      let query = db.from(RUNS).update(patchToRow(patch)).eq("id", id);
      if (onlyIfRunning) query = query.eq("status", "running");
      const { error } = await query;
      check(error, "updateRun");
    },

    async findScrapeRun(apifyRunId): Promise<RunRow | null> {
      const { data, error } = await db.from(RUNS).select("*").eq("apify_run_id", apifyRunId)
        .order("started_at").order("id").limit(1);
      check(error, "findScrapeRun");
      return rowToRun(data?.[0]);
    },

    async transitionRun(row, patch): Promise<RunRow | null> {
      const update = db.from(RUNS).update(patchToRow(patch)).eq("id", row.id).eq("status", "running");
      const claim = row.finishedAt === null ? update.is("finished_at", null) : update.eq("finished_at", row.finishedAt);
      const { data, error } = await claim.select("*").maybeSingle();
      check(error, "transitionRun");
      return rowToRun(data);
    },

    async upsertJobs(jobs: ExternalJob[], fetchedAtIso: string): Promise<{ id: string; url: string }[]> {
      // a batch must not name the same link twice (Postgres refuses to change one row twice in one statement)
      const rows = uniqueByUrl(jobs).map((j) => jobToRow(j, fetchedAtIso));
      if (rows.length === 0) return [];
      const save = (values: object[]) => db.from(JOBS).upsert(values, { onConflict: "url" }).select("id, url");
      let { data, error } = await save(rows);
      if (error?.code === "PGRST204" || error?.code === "42703") {
        // Before migration 75, rows with a source deadline or closure cannot safely round-trip.
        const legacy = rows.flatMap(({ availability, ...row }) => availability.closed || availability.validThrough
          ? [] : [{ ...row, city: availability.remote && !saysRemote(row.city) ? [row.city, "Remote"].filter(Boolean).join(" · ") : row.city }]);
        if (legacy.length === 0) return [];
        ({ data, error } = await save(legacy));
      }
      check(error, "upsertJobs");
      // matched by link: the order of the returned rows is not guaranteed
      return (data ?? []).filter((r): r is { id: string; url: string } => typeof r.id === "string" && typeof r.url === "string");
    },

    async getJobsByIds(ids: string[]): Promise<ExternalJobRow[]> {
      const wanted = ids.slice(0, 100);
      if (wanted.length === 0) return [];
      const { data, error } = await db.from(JOBS).select("*").in("id", wanted);
      check(error, "getJobsByIds");
      const byId = new Map<string, ExternalJobRow>();
      for (const raw of data ?? []) {
        const job = rowToJob(raw);
        if (job) byId.set(job.id, job);
      }
      return wanted.map((id) => byId.get(id)).filter((j): j is ExternalJobRow => Boolean(j));
    },

    async getJobByUrl(url: string): Promise<ExternalJobRow | null> {
      const { data, error } = await db.from(JOBS).select("*").eq("url", url).maybeSingle();
      check(error, "getJobByUrl");
      return rowToJob(data);
    },

    async userCanSeeJob(userId: string, jobId: string): Promise<boolean> {
      const { data, error } = await db.from(RUNS).select("id").eq("user_id", userId).contains("result_ids", [jobId]).limit(1);
      check(error, "userCanSeeJob");
      return (data?.length ?? 0) > 0;
    },

    async setJobProfileId(jobId: string, profileId: string): Promise<void> {
      const { error } = await db.from(JOBS).update({ job_profile_id: profileId }).eq("id", jobId);
      check(error, "setJobProfileId");
    },

    async deleteJobsFetchedBefore(iso: string): Promise<number> {
      const { count, error } = await db.from(JOBS).delete({ count: "exact" }).lt("fetched_at", iso);
      check(error, "deleteJobsFetchedBefore");
      return count ?? 0;
    },
  };
}
