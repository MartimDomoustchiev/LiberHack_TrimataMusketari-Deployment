import type { ApifyRun } from "@/lib/apify/client";
import { isExternalJobSource } from "@/lib/contracts";
import type { ExternalJob, JobLevel, JobProfile, Requirement, SkillKey } from "@/lib/contracts";
import type { JobSource } from "@/lib/jobs/source";
import type { JobsStore } from "@/lib/jobs/store";

/**
 * Shared types of the job search and the link import (DEN-6, DEN-7). Pure: no Next.js, no "server-only", no database.
 *
 * The pending job search schema uses these run status values and error codes.
 */

export const EXTERNAL_SOURCES = ["dev.bg", "jobs.bg", "jobtiger.bg", "zaplata.bg", "linkedin.com"] as const;
export type ExternalSourceId = (typeof EXTERNAL_SOURCES)[number];

/** Check the shared site-key syntax and the jobs lane's allow-list. */
export function isExternalSourceId(value: unknown): value is ExternalSourceId {
  return isExternalJobSource(value) && EXTERNAL_SOURCES.some((site) => site === value);
}

export type RunStatus = "running" | "done" | "failed";

/** Short fixed codes stored in `job_search_runs.error` and shown through the strings. Never an error message. */
export type RunErrorCode = "start-failed" | "failed" | "timeout" | "aborted" | "unreadable" | "empty" | "capped" | "interrupted";

/** One `job_search_runs` row. `keyword` is set for a search, `url` for a pasted link (never both). */
export type RunRow = {
  id: string;
  userId: string;
  source: ExternalSourceId;
  keyword: string | null;
  url: string | null;
  apifyRunId: string | null;
  status: RunStatus;
  resultIds: string[];
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
};
export type NewRun = Omit<RunRow, "id">;
export type RunPatch = Partial<Pick<RunRow, "apifyRunId" | "status" | "resultIds" | "error" | "finishedAt">>;

/** One `external_jobs` row. */
export type ExternalJobRow = ExternalJob & {
  source: ExternalSourceId;
  id: string;
  fetchedAt: string;
  jobProfileId: string | null;
};

/** What the page needs to know about a run. Nothing from the actor is ever passed on. */
export type RunView = { id: string; source: ExternalSourceId; name: string; status: RunStatus; error: string | null };

/** Only the parts of the Apify client the jobs code uses, so tests can inject fakes. */
export type ApifyApi = {
  configured(): boolean;
  startRun(actor: string, input: unknown, opts?: { maxItems?: number; timeoutSecs?: number }): Promise<ApifyRun>;
  getRun(runId: string): Promise<ApifyRun>;
  getItems(datasetId: string, opts?: { limit?: number }): Promise<unknown[]>;
};

/** Which job sites exist. The real implementation reads the registry; tests pass fakes. */
export type SourceDeps = {
  /** Sources a search may use (opt-in sources that are off are left out). */
  sources(): JobSource[];
  sourceById(id: string): JobSource | undefined;
  sourceForUrl(raw: string): JobSource | null;
  isSourceEnabled(source: JobSource): boolean;
};

/** Everything starting and advancing runs needs. */
export type RunDeps = SourceDeps & {
  checkActive?: (jobs: ExternalJob[]) => Promise<Set<string> | null>;
  research?: {
    configured(): boolean;
    takeQuota(): Promise<boolean>;
    find(query: string): Promise<ExternalJob[]>;
  };
  store: JobsStore;
  apify: ApifyApi;
  now(): Date;
  /** `APIFY_MAX_RUNS_PER_DAY` (default 200). */
  maxRunsPerDay: number;
};

/** Everything the job pages need. The three compat functions are placeholders owned by the compat agent (DEN-2). */
export type PageDeps = {
  store: JobsStore;
  sourceById(id: string): JobSource | undefined;
  now(): Date;
  lang: "bg" | "en";
  loadLevels(): Promise<Map<SkillKey, number>>;
  loadJobProfile(id: string): Promise<JobProfile | null>;
  saveJobProfile(profile: Omit<JobProfile, "id">): Promise<JobProfile | null>;
  extractRequirements(input: {
    title: string;
    description: string | null;
    techStack?: string[];
    level?: JobLevel;
    lang?: "bg" | "en";
    /** Asked just before a model call; `false` skips the model (quota is the caller's job). */
    guard?: () => Promise<boolean>;
  }): Promise<Requirement[]>;
  /** `moderationError`: a message when the texts must not be saved in a field every signed-in user can read, else null. */
  moderate(texts: string[]): Promise<string | null>;
  /** One unit of the user's hourly AI quota under `route` (20 characters at most). */
  takeQuota(route: string): Promise<{ ok: true } | { ok: false; message: string }>;
};

// ------------------------------------------------------------------ what the server actions return to the forms

/** Result of "Read the post" (a pasted link). A link whose job is already known never comes back as a state:
 *  it redirects straight to the job page. */
export type LinkImportState =
  | { status: "polling"; runId: string }
  /** The link can't be read: show the "paste the job text instead" form with this message. */
  | { status: "paste"; message: string }
  | { status: "error"; message: string }
  | undefined;

/** Result of "Show my match" (pasted text). Success redirects to the job page. */
export type TextImportState = { status: "error"; message: string } | undefined;

/** Result of "Educate me for this job". */
export type EducateState =
  | { status: "ok"; added: number }
  | { status: "confirm-replace"; message: string }
  | { status: "not-ready"; message: string }
  | { status: "error"; message: string }
  | undefined;
