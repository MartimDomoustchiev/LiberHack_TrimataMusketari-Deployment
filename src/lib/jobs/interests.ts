import "server-only";
import { isNotReady } from "@/lib/career/db";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Records that the user pressed "Educate me for this job" (`job_interests.educate_requested_at`), for the
 * path agent and for recommendations. Tolerant on purpose: it never throws and never blocks the button, because the
 * table may not exist yet and the result is only a signal. Written with the service role (users have no write access).
 * `job_interests` has no known unique key, so it looks for the row first instead of using an upsert.
 */
export async function recordEducateInterest(userId: string, jobProfileId: string): Promise<void> {
  try {
    const db = createAdminClient();
    const now = new Date().toISOString();
    const existing = await db.from("job_interests").select("user_id").eq("user_id", userId).eq("job_profile_id", jobProfileId).limit(1);
    if (existing.error) {
      if (!isNotReady(existing.error)) console.error("job_interests read failed:", existing.error.code);
      return;
    }
    const write =
      (existing.data?.length ?? 0) > 0
        ? await db.from("job_interests").update({ educate_requested_at: now }).eq("user_id", userId).eq("job_profile_id", jobProfileId)
        : await db.from("job_interests").insert({ user_id: userId, job_profile_id: jobProfileId, educate_requested_at: now });
    if (write.error && !isNotReady(write.error)) console.error("job_interests write failed:", write.error.code);
  } catch {
    // a signal only: never break the page for it
  }
}
