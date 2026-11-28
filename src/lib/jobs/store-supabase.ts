import "server-only";
import type { ExternalJob } from "@/lib/contracts";
import type { ExternalSourceId } from "@/lib/jobs/types";
import { isNotReady } from "@/lib/career/db";
import { jobToRow, patchToRow, rowToJob, rowToRun, runToRow, uniqueByUrl } from "@/lib/jobs/external";
import type { Commitment } from "@/lib/jobs/limits";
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

export function supabaseJobsStore(): JobsStore {
  const db = createAdminClient();

  return {
    async searchStartTimes(userId: string, sinceIso: string): Promise<string[]> {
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

    async runCommitments(sinceIso: string): Promise<Commitment[]> {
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

    async listLinkRunStarts(userId: string, sinceIso: string): Promise<{ id: string; startedAt: string }[]> {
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

    async insertRun(run: NewRun): Promise<RunRow> {
      const { data, error } = await db.from(RUNS).insert(runToRow(run)).select("*").single();
      check(error, "insertRun");
      const row = rowToRun(data);
      if (!row) throw new Error("jobs store insertRun returned no usable row");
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

    async upsertJobs(jobs: ExternalJob[], fetchedAtIso: string): Promise<{ id: string; url: string }[]> {
      // a batch must not name the same link twice (Postgres refuses to change one row twice in one statement)
      const rows = uniqueByUrl(jobs).map((j) => jobToRow(j, fetchedAtIso));
      if (rows.length === 0) return [];
      const { data, error } = await db.from(JOBS).upsert(rows, { onConflict: "url" }).select("id, url");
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

    async deleteJobsFetchedBefore(iso: string): Promise<void> {
      const { error } = await db.from(JOBS).delete().lt("fetched_at", iso);
      check(error, "deleteJobsFetchedBefore");
    },
  };
}
