import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadJobProfile } from "@/lib/compat/job-profiles";
import { isUuid } from "@/lib/compat/job-profiles-core";
import { educateMeForJob } from "@/lib/career/educate";
import { markRoleInterest } from "@/lib/career/interests";

export type StartPathResult =
  | { ok: true; started: true }
  | { ok: false; reason: "confirm-replace"; message: string }
  | { ok: false; reason: "invalid" | "signed-out" | "not-found" | "not-ready" | "failed"; message?: string };

/**
 * Record the signed-in user's career choice and create or extend their learning path through ALE-6.
 * The learning action requires explicit confirmation before replacing an existing legacy path.
 */
export async function startPathForJob(jobProfileId: string, options?: { replace?: boolean }): Promise<StartPathResult> {
  if (!isUuid(jobProfileId)) return { ok: false, reason: "invalid" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: "signed-out" };

  const job = await loadJobProfile(jobProfileId);
  if (!job || job.source !== "role") return { ok: false, reason: "not-found" };

  const result = await educateMeForJob(job.id, options?.replace ? { replace: true } : undefined);
  if (!result.ok) {
    return { ok: false, reason: result.confirmReplace ? "confirm-replace" : "not-ready", message: result.error };
  }

  // Save the choice after learning succeeds so a dismissed replacement prompt leaves the user's goal alone. The path
  // exists by now, so a failed marker write must not turn this into an error: the user would press the button again and
  // get a second gap chapter. They land on the path page either way; only the "chosen" highlight is missing.
  const saved = await markRoleInterest(user.id, job.id, "chosen");
  if (saved !== "ok") console.error(`[career] the path was created but the chosen career could not be saved (${saved})`);
  return { ok: true, started: true };
}
