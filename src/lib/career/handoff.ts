import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadJobProfile } from "@/lib/compat/job-profiles";
import { isUuid } from "@/lib/compat/job-profiles-core";
import { markRoleInterest } from "@/lib/career/interests";

export type StartPathResult =
  | { ok: true; started: false }
  | { ok: false; reason: "invalid" | "signed-out" | "not-found" | "not-ready" | "failed" };

/**
 * THE handoff from "the user chose a career" (DEN-3) to the path generation of Aleksandar (ALE-2).
 *
 * TODAY it only RECORDS the choice for the signed-in user (`markRoleInterest(..., "chosen")`: it sets
 * job_interests.educate_requested_at, and liked_at too, because only a liked row is a career goal, see
 * src/lib/career/interests-core.ts) and returns `{ ok: true, started: false }`: it does NOT build or replace a path.
 * The existing path flow replaces a path destructively (src/app/actions/path.ts regeneratePath -> src/lib/paths.ts
 * replacePath), so replacing the user's path silently is not acceptable.
 *
 * TODO(ALE-2): when the v3 path pipeline exists, this is the ONE place to call it: build or extend the path for
 * this job profile, set `paths.target_job_id` (Aleksandar's column), and return `{ ok: true, started: true }`.
 * `/career` then sends the user to the new path instead of showing "your path stays as it is".
 *
 * The signed-in user comes from the session, never from an argument, so nobody can record a choice for someone else.
 */
export async function startPathForJob(jobProfileId: string): Promise<StartPathResult> {
  if (!isUuid(jobProfileId)) return { ok: false, reason: "invalid" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: "signed-out" };

  const job = await loadJobProfile(jobProfileId);
  if (!job) return { ok: false, reason: "not-found" };

  const saved = await markRoleInterest(user.id, job.id, "chosen");
  if (saved === "not-ready") return { ok: false, reason: "not-ready" };
  if (saved !== "ok") return { ok: false, reason: "failed" };
  return { ok: true, started: false };
}
