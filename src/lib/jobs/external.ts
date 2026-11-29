import type { ExternalJob } from "@/lib/contracts";
import { readJobDeadline } from "@/lib/jobs/activity";
import type { JobSource } from "@/lib/jobs/source";
import { isExternalSourceId, type ExternalJobRow, type NewRun, type RunPatch } from "@/lib/jobs/types";
import type { RunRow, RunStatus } from "@/lib/jobs/types";
import { MAX_LINK_LENGTH, safeHttpsUrl } from "@/lib/jobs/urls";

/**
 * Everything between "an actor gave us an ad" and "a row in external_jobs", and back. Pure.
 *
 * The actor output shapes in PARALLEL_PLAN.md come from the actor pages and are NOT confirmed by a real run, and
 * each site's mapper (`source.toExternalJob`) is written against that unconfirmed shape. So nothing a mapper returns
 * is trusted here: the result is rebuilt from explicit fields (extra keys such as LinkedIn's `poster*` recruiter
 * fields can never get through), checked, and capped.
 */

export const CAPS = {
  title: 200,
  company: 120,
  city: 80,
  salary: 160,
  sourceJobId: 200,
  description: 20_000,
  techItems: 30,
  techItemLength: 40,
} as const;

// ------------------------------------------------------------------ urls

/** Parameters that only track where a click came from. Removing them lets the same ad be found by its link. */
const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "refid",
  "trackingid",
  "trk",
  "trkinfo",
  "originalsubdomain",
  "lipi",
  "midtoken",
  "midsig",
]);

/**
 * One form of a job link, used as the unique key in `external_jobs.url` and to find a pasted link again:
 * https only, no credentials or custom port, no fragment, no tracking parameters, no trailing slash.
 * Returns null for anything else.
 */
export function canonicalJobUrl(raw: unknown): string | null {
  const safe = safeHttpsUrl(raw);
  if (!safe) return null;
  const url = new URL(safe);
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (key.toLowerCase().startsWith("utm_") || TRACKING_PARAMS.has(key.toLowerCase())) url.searchParams.delete(key);
  }
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  const out = url.toString();
  return out.length <= MAX_LINK_LENGTH ? out : null;
}

// ------------------------------------------------------------------ cleaning one ad

function cap(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim().slice(0, max).trim();
  return text || null;
}

/** Long text keeps its line breaks (an ad's description), but never more than `max` characters. */
function capLong(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max)
    .trim();
  return text || null;
}

/** An ISO time, or null. Actors sometimes give "2 days ago"; that would also break a timestamp column, so it is dropped. */
function isoOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const t = Date.parse(value.trim());
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function cleanTechStack(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const text = cap(item, CAPS.techItemLength);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
    if (out.length >= CAPS.techItems) break;
  }
  return out;
}

function jobAvailability(row: Raw): Pick<ExternalJob, "closed" | "validThrough" | "remote"> {
  const deadline = readJobDeadline(row.validThrough);
  return {
    ...(row.closed === true && { closed: true }),
    ...(deadline && { validThrough: deadline }),
    ...(row.remote === true && { remote: true }),
  };
}

/**
 * Rebuilds one mapped ad from its known fields only, or returns null when it is unusable:
 * not from this source, no title, no https link, or a link that is not on the site's own host (the original-post link
 * on a card must really lead to the site it names).
 */
export function sanitizeExternalJob(job: unknown, source: Pick<JobSource, "id" | "matches">): ExternalJob | null {
  if (!job || typeof job !== "object") return null;
  const j = job as Record<string, unknown>;
  if (!isExternalSourceId(j.source) || j.source !== source.id) return null;
  const url = canonicalJobUrl(j.url);
  if (!url) return null;
  try {
    if (!source.matches(new URL(url))) return null;
  } catch {
    return null;
  }
  const title = cap(j.title, CAPS.title);
  if (!title) return null;
  return {
    source: source.id,
    sourceJobId: cap(j.sourceJobId, CAPS.sourceJobId) ?? url,
    url,
    title,
    company: cap(j.company, CAPS.company),
    city: cap(j.city, CAPS.city),
    salaryText: cap(j.salaryText, CAPS.salary),
    postedAt: isoOrNull(j.postedAt),
    description: capLong(j.description, CAPS.description),
    ...jobAvailability(j),
    techStack: cleanTechStack(j.techStack),
  };
}

/**
 * Maps a dataset's items with the site's own mapper. An item the mapper throws on or refuses is skipped, ads are
 * de-duplicated by link, and at most `keep` are kept. Items beyond the first `keep * 2` are never looked at.
 */
export function mapItems(source: Pick<JobSource, "id" | "matches" | "toExternalJob">, items: unknown[], keep: number, fetchedAt?: Date): ExternalJob[] {
  const out = new Map<string, ExternalJob>();
  for (const item of items.slice(0, keep * 2)) {
    let mapped: unknown;
    try {
      mapped = fetchedAt ? source.toExternalJob(item, fetchedAt) : source.toExternalJob(item);
    } catch {
      continue; // one odd item must not lose the whole run
    }
    const job = sanitizeExternalJob(mapped, source);
    if (!job) continue;
    if (!out.has(job.url) || job.closed) out.set(job.url, job);
  }
  return [...out.values()].slice(0, keep);
}

// ------------------------------------------------------------------ database rows (snake_case)

/**
 * The `external_jobs` insert/update payload, built field by field. `job_profile_id` is deliberately not in it, so
 * fetching the same ad again never wipes the profile that was saved for it.
 */
export function jobToRow(job: ExternalJob, fetchedAtIso: string) {
  return {
    source: job.source,
    source_job_id: job.sourceJobId,
    url: job.url,
    title: job.title,
    company: job.company,
    city: job.city,
    salary_text: job.salaryText,
    posted_at: job.postedAt,
    description: job.description?.slice(0, 10_000) ?? null,
    tech_stack: job.techStack,
    fetched_at: fetchedAtIso,
    availability: jobAvailability(job),
  };
}

/** One batch for an upsert: Postgres refuses to change the same row twice in one statement, so duplicate links are dropped. */
export function uniqueByUrl(jobs: ExternalJob[]): ExternalJob[] {
  const seen = new Set<string>();
  return jobs.filter((j) => (seen.has(j.url) ? false : (seen.add(j.url), true)));
}

type Raw = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** A database row -> an ExternalJobRow. Tolerant of null columns; returns null when the row has no id, title or link. */
export function rowToJob(row: Raw | null | undefined): ExternalJobRow | null {
  if (!row) return null;
  const id = str(row.id);
  const url = str(row.url);
  const title = str(row.title);
  const source = row.source;
  if (!id || !url || !title || !isExternalSourceId(source)) return null;
  return {
    id,
    source,
    sourceJobId: str(row.source_job_id) ?? url,
    url,
    title,
    company: str(row.company),
    city: str(row.city),
    salaryText: str(row.salary_text),
    postedAt: str(row.posted_at),
    description: str(row.description),
    techStack: Array.isArray(row.tech_stack) ? row.tech_stack.filter((x): x is string => typeof x === "string") : [],
    ...jobAvailability(row.availability && typeof row.availability === "object" ? row.availability as Raw : {}),
    fetchedAt: str(row.fetched_at) ?? new Date(0).toISOString(),
    jobProfileId: str(row.job_profile_id),
  };
}

const STATUSES: readonly RunStatus[] = ["running", "done", "failed"];

/** A `job_search_runs` row -> RunRow, or null when it is not usable. */
export function rowToRun(row: Raw | null | undefined): RunRow | null {
  if (!row) return null;
  const id = str(row.id);
  const userId = str(row.user_id);
  const source = row.source;
  const status = str(row.status);
  const startedAt = str(row.started_at);
  if (!id || !userId || !startedAt || !isExternalSourceId(source)) return null;
  if (!status || !STATUSES.includes(status as RunStatus)) return null;
  return {
    id,
    userId,
    source,
    keyword: str(row.keyword),
    url: str(row.url),
    apifyRunId: str(row.apify_run_id),
    status: status as RunStatus,
    resultIds: Array.isArray(row.result_ids) ? row.result_ids.filter((x): x is string => typeof x === "string") : [],
    error: str(row.error),
    startedAt,
    finishedAt: str(row.finished_at),
  };
}

export function runToRow(run: NewRun) {
  return {
    user_id: run.userId,
    source: run.source,
    keyword: run.keyword,
    url: run.url,
    apify_run_id: run.apifyRunId,
    status: run.status,
    result_ids: run.resultIds,
    error: run.error,
    started_at: run.startedAt,
    finished_at: run.finishedAt,
  };
}

export function patchToRow(patch: RunPatch): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if ("apifyRunId" in patch) out.apify_run_id = patch.apifyRunId;
  if ("status" in patch) out.status = patch.status;
  if ("resultIds" in patch) out.result_ids = patch.resultIds;
  if ("error" in patch) out.error = patch.error;
  if ("finishedAt" in patch) out.finished_at = patch.finishedAt;
  return out;
}
