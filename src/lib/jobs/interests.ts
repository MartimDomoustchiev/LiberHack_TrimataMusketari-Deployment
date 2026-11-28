import "server-only";
import { isNotReady } from "@/lib/career/db";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Records that the user pressed "Educate me for this job" (`job_interests.educate_requested_at`), for the
 * path agent and for recommendations. Tolerant on purpose: it never throws and never blocks the button, because the
 * table may not exist yet and the result is only a signal. Written with the service role (users have no write access).
 * The composite key keeps retries on the same row and the upsert leaves any existing liked_at intact.
 */
export async function recordEducateInterest(userId: string, jobProfileId: string): Promise<void> {
  try {
    const db = createAdminClient();
    const now = new Date().toISOString();
    const { error } = await db.from("job_interests").upsert(
      { user_id: userId, job_profile_id: jobProfileId, educate_requested_at: now },
      { onConflict: "user_id,job_profile_id" },
    );
    if (error && !isNotReady(error)) console.error("job_interests write failed:", error.code);
  } catch {
    // a signal only: never break the page for it
  }
}
