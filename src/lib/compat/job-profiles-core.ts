import type { JobLevel, JobProfile, JobSourceId } from "@/lib/contracts";
import { cleanText, sanitizeRequirements } from "@/lib/compat/requirements-core";

/**
 * Pure part of the `job_profiles` table: validating what goes in and cleaning what comes out. No database
 * and no Next.js, so it is unit-tested directly; `job-profiles.ts` does the reading and writing.
 */

export const JOB_LEVELS: readonly JobLevel[] = ["intern", "junior", "mid", "senior"];
export const JOB_PROFILE_SOURCES: readonly JobSourceId[] = ["role", "listing", "external"];

export const MAX_TITLE = 120;
export const MAX_COMPANY = 120;
export const MAX_CITY = 80;
export const MAX_URL = 2048;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Postgres rejects a malformed uuid with an error (22P02) that is not "not ready", so check it before every query by id. */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function isJobLevel(value: unknown): value is JobLevel {
  return typeof value === "string" && (JOB_LEVELS as readonly string[]).includes(value);
}

export function isJobSource(value: unknown): value is JobSourceId {
  return typeof value === "string" && (JOB_PROFILE_SOURCES as readonly string[]).includes(value);
}

/** A link to keep with a job: an absolute http(s) URL as given, or a path inside this site. Anything else is dropped. */
export function cleanJobUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!url || url.length > MAX_URL || /[\s\u0000-\u001f]/.test(url)) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** `ilike` pattern for an exact, case-insensitive match: the wildcard characters are escaped. */
export function exactIlike(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}

/** Cleans a profile before it is saved. Null when it can't be saved (no title, unknown source or level). */
export function cleanJobProfileInput(p: Omit<JobProfile, "id">): Omit<JobProfile, "id"> | null {
  const title = cleanText(p.title, MAX_TITLE);
  if (!title || !isJobSource(p.source) || !isJobLevel(p.level)) return null;
  const rawUrl = typeof p.url === "string" && p.url.trim() !== "" ? p.url : null;
  const url = rawUrl === null ? null : cleanJobUrl(rawUrl);
  if (rawUrl !== null && url === null) return null; // a bad link is refused rather than saved as a link-less duplicate
  return {
    source: p.source,
    title,
    company: cleanText(p.company, MAX_COMPANY) || null,
    city: cleanText(p.city, MAX_CITY) || null,
    url,
    level: p.level,
    requirements: sanitizeRequirements(p.requirements, { level: p.level }),
  };
}

/** A `job_profiles` row -> JobProfile. The requirements are cleaned again on the way out (other agents write this table too). */
export function jobProfileFromRow(row: unknown): JobProfile | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const title = cleanText(r.title, MAX_TITLE);
  if (!isUuid(r.id) || !title || !isJobSource(r.job_source)) return null;
  const level: JobLevel = isJobLevel(r.job_level) ? r.job_level : "junior";
  return {
    id: r.id,
    source: r.job_source,
    title,
    company: cleanText(r.company, MAX_COMPANY) || null,
    city: cleanText(r.city, MAX_CITY) || null,
    url: cleanJobUrl(r.url),
    level,
    requirements: sanitizeRequirements(r.requirements, { level }),
  };
}

/** Map a validated profile to the columns used by job profile writes. */
export function jobProfileToRow(profile: Omit<JobProfile, "id">) {
  const { source, level, ...fields } = profile;
  return { ...fields, job_source: source, job_level: level };
}

/** Columns read from `job_profiles`. */
export const JOB_PROFILE_COLUMNS = "id, job_source, title, company, city, url, job_level, requirements";
