/**
 * Helpers shared by the profile & jobs code (Denislav's part).
 *
 * The v3 tables (linkedin_imports, skill_evidence, job_profiles, compat_snapshots, external_jobs,
 * job_search_runs, job_interests) are created by Martin's Day 0 migration, which has not been applied
 * yet. Code must deploy first and work both before and after that migration, so every query against
 * those tables treats "table missing" as "feature not ready yet" instead of crashing
 * (execution.md §4). Pure: no Next.js and no "server-only", so it can be unit-tested.
 */

type DbError = { code?: string | null; message?: string | null } | null | undefined;

/** PostgREST / Postgres codes for a missing table, column or function. */
const NOT_READY_CODES = new Set(["PGRST205", "42P01", "PGRST204", "42703", "PGRST202", "42883"]);

export function isNotReady(error: DbError): boolean {
  return Boolean(error?.code && NOT_READY_CODES.has(error.code));
}

/** Postgres unique-violation: used to detect "this row is already there" (e.g. the same job URL twice). */
export function isUniqueViolation(error: DbError): boolean {
  return error?.code === "23505";
}
