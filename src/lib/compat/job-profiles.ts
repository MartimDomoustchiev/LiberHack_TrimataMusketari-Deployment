import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { isNotReady, isUniqueViolation } from "@/lib/career/db";
import type { JobLevel, JobProfile } from "@/lib/contracts";
import {
  JOB_PROFILE_COLUMNS, cleanJobProfileInput, exactIlike, isUuid, jobProfileFromRow, jobProfileToRow,
} from "@/lib/compat/job-profiles-core";

/**
 * The `job_profiles` cache stores role and job details, requirements, and a unique URL where available.
 * It holds no personal data and any signed-in user may read it, but only server code writes it (service role).
 * Every function treats a missing table as "not ready yet" (null / empty) and never throws.
 * NOTE: `loadJobProfile` and `loadJobProfiles` read with the service role, so the CALLER decides who may see
 * what (for example only ids from the user's own rows).
 */

const logFailure = (what: string, error: { code?: string | null } | null) => {
  if (!isNotReady(error)) console.error(`job_profiles ${what} failed:`, error?.code);
};

/** A job with a link is saved by that link (upsert on the unique `url`); a link-less role by source + title + level. */
export async function saveJobProfile(profile: Omit<JobProfile, "id">): Promise<JobProfile | null> {
  try {
    const clean = cleanJobProfileInput(profile);
    if (!clean) return null;
    const admin = createAdminClient();
    return clean.url ? await saveByUrl(admin, clean, clean.url) : await saveWithoutUrl(admin, clean);
  } catch {
    console.error("saveJobProfile threw");
    return null;
  }
}

async function saveByUrl(admin: SupabaseClient, clean: Omit<JobProfile, "id">, url: string): Promise<JobProfile | null> {
  if (clean.requirements.length === 0) {
    // never wipe requirements that are already cached: a caller without any must not undo an earlier save
    const { data } = await admin.from("job_profiles").select(JOB_PROFILE_COLUMNS).eq("url", url).maybeSingle();
    const existing = jobProfileFromRow(data);
    if (existing) return existing;
  }
  const { data, error } = await admin.from("job_profiles")
    .upsert(jobProfileToRow({ ...clean, url }), { onConflict: "url" })
    .select(JOB_PROFILE_COLUMNS).single();
  if (error) {
    logFailure("upsert", error);
    return null;
  }
  return jobProfileFromRow(data);
}

/** The link-less profile with this source, title, level, company and city (the title is matched exactly, ignoring case). */
async function findWithoutUrl(admin: SupabaseClient, clean: Omit<JobProfile, "id" | "requirements">) {
  let q = admin
    .from("job_profiles")
    .select(JOB_PROFILE_COLUMNS)
    .eq("job_source", clean.source)
    .eq("job_level", clean.level)
    .is("url", null);
  // PostgREST reads "*" in like/ilike filters as a wildcard, and backslash escaping does not cover it, so a title with
  // a "*" (for example a typed dream "C* developer") is matched exactly instead of by pattern
  q = clean.title.includes("*") ? q.eq("title", clean.title) : q.ilike("title", exactIlike(clean.title));
  q = clean.company === null ? q.is("company", null) : q.eq("company", clean.company);
  q = clean.city === null ? q.is("city", null) : q.eq("city", clean.city);
  const { data, error } = await q.order("id").limit(1).maybeSingle();
  return { row: jobProfileFromRow(data), error };
}

/**
 * Find only, never write: the shared role profile (source "role", no link) with this title and level, or null when there is
 * none or the table is not there yet. The title is cleaned the same way as when saving, so it finds what `saveJobProfile`
 * saved. Lets a caller skip an AI call (and its quota) for a role whose requirements are already cached.
 */
export async function findRoleProfile(role: { title: string; level: JobLevel }): Promise<JobProfile | null> {
  try {
    const clean = cleanJobProfileInput({ source: "role", title: role.title, company: null, city: null, url: null, level: role.level, requirements: [] });
    if (!clean) return null;
    const { row, error } = await findWithoutUrl(createAdminClient(), clean);
    if (error) {
      logFailure("find", error);
      return null;
    }
    return row;
  } catch {
    return null;
  }
}

/** A NULL url never conflicts, so an upsert would add a duplicate every time: find the row first, insert only when missing. */
async function saveWithoutUrl(admin: SupabaseClient, clean: Omit<JobProfile, "id">): Promise<JobProfile | null> {
  const find = () => findWithoutUrl(admin, clean);

  const found = await find();
  if (found.error) {
    logFailure("lookup", found.error);
    return null;
  }
  if (found.row) {
    // first requirements win: a shared role is never rewritten by someone else's call; it is only filled in when empty
    if (found.row.requirements.length === 0 && clean.requirements.length > 0) {
      const { data, error } = await admin.from("job_profiles").update({ requirements: clean.requirements }).eq("id", found.row.id).select(JOB_PROFILE_COLUMNS).single();
      if (error) {
        logFailure("update", error);
        return found.row;
      }
      return jobProfileFromRow(data) ?? found.row;
    }
    return found.row;
  }

  const { data, error } = await admin.from("job_profiles")
    .insert(jobProfileToRow(clean)).select(JOB_PROFILE_COLUMNS).single();
  if (!error) return jobProfileFromRow(data);
  if (isUniqueViolation(error)) return (await find()).row; // someone saved the same role a moment ago
  logFailure("insert", error);
  return null;
}

/** One job profile by id; null when the id is malformed, the row is missing or the table is not there yet. */
export async function loadJobProfile(id: string): Promise<JobProfile | null> {
  if (!isUuid(id)) return null;
  try {
    const { data, error } = await createAdminClient().from("job_profiles").select(JOB_PROFILE_COLUMNS).eq("id", id).maybeSingle();
    if (error) {
      logFailure("read", error);
      return null;
    }
    return jobProfileFromRow(data);
  } catch {
    return null;
  }
}

/** Several job profiles by id in one query (malformed ids are skipped). The result is in no particular order. */
export async function loadJobProfiles(ids: string[]): Promise<JobProfile[]> {
  const valid = [...new Set(ids.filter(isUuid))].slice(0, 50);
  if (valid.length === 0) return [];
  try {
    const { data, error } = await createAdminClient().from("job_profiles").select(JOB_PROFILE_COLUMNS).in("id", valid);
    if (error) {
      logFailure("read many", error);
      return [];
    }
    return (data ?? []).map(jobProfileFromRow).filter((p): p is JobProfile => p !== null);
  } catch {
    return [];
  }
}
