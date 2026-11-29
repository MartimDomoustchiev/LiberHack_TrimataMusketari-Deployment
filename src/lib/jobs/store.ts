import type { ExternalJob } from "@/lib/contracts";
import type { ExternalSourceId } from "@/lib/jobs/types";
import type { DailyStarts, LinkStart, RunCommitments } from "@/lib/jobs/limits";
import type { ExternalJobRow, NewRun, RunPatch, RunRow } from "@/lib/jobs/types";

/**
 * Thrown by a store when a v3 table or column is missing (the Day 0 migration has not been applied yet).
 * Every caller turns it into "feature not ready yet": a friendly message, never a crash or a blank page.
 */
export class NotReadyError extends Error {
  constructor() {
    super("not-ready");
    this.name = "NotReadyError";
  }
}

/** Preserve the unavailable state when an optional database operation fails. */
export function rethrowNotReady(error: unknown): void {
  if (error instanceof NotReadyError) throw error;
}

/**
 * The database side of the job search, as a small interface, so the logic above it is pure and testable.
 * The real implementation (`store-supabase.ts`) uses the service-role client for everything: users can only read
 * their own rows (RLS) and ALL writes go through server code. Authorization is therefore the caller's job:
 * a user may only see runs where `userId` is theirs, and only jobs that are in one of their own runs
 * (`userCanSeeJob`).
 *
 * Every method throws `NotReadyError` for a missing table, and a plain Error for anything else.
 */
export interface JobsStore {
  /** Start times for the initial check, or the database's decision after this request inserts its rows. */
  searchStartTimes(userId: string, sinceIso: string): Promise<DailyStarts<string>>;
  /** How many link runs the user started since `sinceIso` that really used Apify (cached links don't count). */
  countLinkRuns(userId: string, sinceIso: string): Promise<number>;
  /** `apify_run_id` of every row (all users) since `sinceIso`, non-null only. Duplicates are expected (reused runs). */
  apifyRunIdsSince(sinceIso: string): Promise<string[]>;
  /** The newest finished run of ANY user for this source and keyword, finished since `sinceIso`. */
  findDoneRun(source: ExternalSourceId, keyword: string, sinceIso: string): Promise<RunRow | null>;
  /**
   * The newest finished run of ANY user for exactly this (canonical) pasted link, finished since `sinceIso`. A link's
   * ad is saved under the URL the ACTOR returns, which can differ from the pasted one (a slug, another host form), so
   * `getJobByUrl(pasted)` alone would miss it and every paste would start a paid run again.
   */
  findDoneLinkRun(url: string, sinceIso: string): Promise<RunRow | null>;
  /** A run of ANY user for this source and keyword that is still running and already has its Apify run id (a second identical search follows it instead of paying again). */
  findRunningRun(source: ExternalSourceId, keyword: string, sinceIso: string): Promise<RunRow | null>;
  /** The paid runs reserved for this request, or the legacy rows used to estimate the remaining budget. */
  runCommitments(sinceIso: string): Promise<RunCommitments>;
  /** Paid and pending links for the initial check, or the database's decision after the new row is inserted. */
  listLinkRunStarts(userId: string, sinceIso: string): Promise<DailyStarts<LinkStart>>;
  /** Deletes the user's OWN rows (used to give back a reservation that turned out to be over a limit). */
  deleteRuns(userId: string, ids: string[]): Promise<void>;
  insertRun(run: NewRun): Promise<RunRow>;
  getRun(id: string): Promise<RunRow | null>;
  /** With `onlyIfRunning`, a run that already finished is left alone (a slow poll must not undo a finished one). */
  updateRun(id: string, patch: RunPatch, onlyIfRunning: boolean): Promise<void>;
  /** Earliest row for a shared scrape, including when a follower is the first to poll. */
  findScrapeRun(apifyRunId: string): Promise<RunRow | null>;
  /** Update a running row only if its finalization claim still matches the observed value. */
  transitionRun(row: RunRow, patch: RunPatch): Promise<RunRow | null>;
  /** Saves jobs by url (insert or update) and returns the id of each. The job's `job_profile_id` is never touched. */
  upsertJobs(jobs: ExternalJob[], fetchedAtIso: string): Promise<{ id: string; url: string }[]>;
  /** In the order of `ids`; ids that no longer exist are left out. */
  getJobsByIds(ids: string[]): Promise<ExternalJobRow[]>;
  getJobByUrl(url: string): Promise<ExternalJobRow | null>;
  /** True only when the job is in the result ids of one of THIS user's own runs. */
  userCanSeeJob(userId: string, jobId: string): Promise<boolean>;
  setJobProfileId(jobId: string, profileId: string): Promise<void>;
  /** Housekeeping: ads older than 30 days are deleted. */
  deleteJobsFetchedBefore(iso: string): Promise<number>;
}
