import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { isNotReady, isUniqueViolation } from "@/lib/career/db";
import type { JobProfile } from "@/lib/compat/contracts-shim";
import { isUuid } from "@/lib/compat/job-profiles-core";
import { loadJobProfiles } from "@/lib/compat/job-profiles";
import { selectOwnRoles } from "@/lib/career/interests-core";

/**
 * `job_interests` (user_id, job_profile_id, liked_at, educate_requested_at): the careers a person added
 * ("liked_at") and the one they chose ("educate_requested_at"; the latest one counts). A person only ever
 * reads their own rows (RLS) and rows are written here with the service role for the SIGNED-IN user's id, which
 * callers take from the session, never from a form.
 * Only rows with `liked_at` are careers (the rule is in `interests-core.ts`): the jobs area also writes rows with
 * `educate_requested_at` alone ("Educate me for this job"), and those are not career goals.
 * Everything is tolerant of the table not existing yet.
 */

export type InterestResult = "ok" | "not-ready" | "failed";

/** Marks a role as "added" (liked) or "chosen" (educate requested) for one user. */
export async function markRoleInterest(userId: string, jobProfileId: string, kind: "added" | "chosen"): Promise<InterestResult> {
  if (!isUuid(userId) || !isUuid(jobProfileId)) return "failed";
  try {
    const admin = createAdminClient();
    const now = new Date().toISOString();

    const update = async (existing: { liked_at: string | null }) => {
      const patch: Record<string, string> = {};
      if (kind === "chosen") patch.educate_requested_at = now;
      if (!existing.liked_at) patch.liked_at = now;
      if (Object.keys(patch).length === 0) return null;
      const { error } = await admin.from("job_interests").update(patch).eq("user_id", userId).eq("job_profile_id", jobProfileId);
      return error;
    };

    // limit(1), not maybeSingle(): job_interests has no unique key, and two rows for one role (a race) would make
    // maybeSingle() fail every time after that
    const { data: found, error: readError } = await admin
      .from("job_interests")
      .select("liked_at")
      .eq("user_id", userId)
      .eq("job_profile_id", jobProfileId)
      .limit(1);
    if (readError) {
      if (isNotReady(readError)) return "not-ready";
      console.error("job_interests read failed:", readError.code);
      return "failed";
    }

    const existing = Array.isArray(found) ? (found[0] as { liked_at: string | null } | undefined) : undefined;
    if (existing) {
      const error = await update(existing);
      if (error) {
        console.error("job_interests update failed:", error.code);
        return "failed";
      }
      return "ok";
    }

    const { error } = await admin
      .from("job_interests")
      .insert({ user_id: userId, job_profile_id: jobProfileId, liked_at: now, educate_requested_at: kind === "chosen" ? now : null });
    if (!error) return "ok";
    if (isNotReady(error)) return "not-ready";
    if (isUniqueViolation(error)) {
      // saved a moment ago by another request (maybe the jobs area's educate-only row): apply the change to that row, and
      // make sure it counts as liked, because only liked rows are careers
      const retry = await update({ liked_at: null });
      return retry ? "failed" : "ok";
    }
    console.error("job_interests insert failed:", error.code);
    return "failed";
  } catch {
    console.error("markRoleInterest threw");
    return "failed";
  }
}

/**
 * The careers this user added or chose, and which one is chosen (the latest request). Reads only the user's own rows,
 * and only those with `liked_at` (a row with just `educate_requested_at` is a job ad the person asked to learn for, not
 * a career goal: see `selectOwnRoles`). The filter is in the query too: Postgres sorts NULLs first on a descending
 * order, so without it a person with many educate-only rows would push their real goals past the limit.
 */
export async function loadOwnRoles(supabase: SupabaseClient, userId: string): Promise<{ roles: JobProfile[]; chosen: JobProfile | null }> {
  try {
    const { data, error } = await supabase
      .from("job_interests")
      .select("job_profile_id, liked_at, educate_requested_at")
      .eq("user_id", userId)
      .not("liked_at", "is", null)
      .order("liked_at", { ascending: false })
      .limit(50);
    if (error) {
      if (!isNotReady(error)) console.error("job_interests read failed:", error.code);
      return { roles: [], chosen: null };
    }
    const rows = Array.isArray(data) ? (data as { job_profile_id: unknown; liked_at: unknown; educate_requested_at: unknown }[]) : [];
    const ids = rows.map((r) => r.job_profile_id).filter(isUuid);
    // only the person's own ids go to the service-role read; job profiles hold no personal data
    return selectOwnRoles(rows, await loadJobProfiles(ids));
  } catch {
    return { roles: [], chosen: null };
  }
}
