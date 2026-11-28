import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadJobProfile } from "@/lib/compat/job-profiles";
import { isUuid } from "@/lib/compat/job-profiles-core";
import { educateMeForJob } from "@/lib/career/educate";
import { markRoleInterest } from "@/lib/career/interests";

export type StartPathResult =
  | { ok: true; started: true }
  | { ok: false; reason: "invalid" | "signed-out" | "not-found" | "not-ready" | "failed" };

/**
 * Record the signed-in user's career choice and create or extend their learning path through ALE-6.
 * The learning action requires explicit confirmation before replacing an existing legacy path.
 */
export async function startPathForJob(jobProfileId: string): Promise<StartPathResult> {
  if (!isUuid(jobProfileId)) return { ok: false, reason: "invalid" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: "signed-out" };

  const job = await loadJobProfile(jobProfileId);
  if (!job || job.source !== "role") return { ok: false, reason: "not-found" };

  const saved = await markRoleInterest(user.id, job.id, "chosen");
  if (saved === "not-ready") return { ok: false, reason: "not-ready" };
  if (saved !== "ok") return { ok: false, reason: "failed" };
  const result = await educateMeForJob(job.id);
  return result.ok ? { ok: true, started: true } : { ok: false, reason: "not-ready" };
}
