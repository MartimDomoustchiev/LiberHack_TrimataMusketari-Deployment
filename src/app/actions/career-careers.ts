"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { str, type ActionState } from "@/lib/form";
import { takeAiQuota } from "@/lib/ai/usage";
import { MAX_DREAM_LENGTH } from "@/lib/ai/path";
import { moderationError } from "@/lib/moderation";
import { getCareerT } from "@/lib/career/t";
import { v3Disabled } from "@/lib/career/guard";
import { MAX_OWN_ROLES, MAX_ROLE_TITLE, fallbackRoleForDream, guessLevel } from "@/lib/career/careers-core";
import { startPathForJob } from "@/lib/career/handoff";
import { loadOwnRoles, markRoleInterest } from "@/lib/career/interests";
import { extractRequirements } from "@/lib/compat/requirements";
import { cleanText } from "@/lib/compat/requirements-core";
import { isUuid } from "@/lib/compat/job-profiles-core";
import { findRoleProfile, loadJobProfile, saveJobProfile } from "@/lib/compat/job-profiles";

/**
 * Server actions of the careers page (DEN-3). Both are behind FEATURE_V3, authenticate themselves
 * and only write rows for the signed-in user. Only async functions are exported
 * from this file; the logic lives in src/lib/career/**.
 */

type ChooseCareerState = (ActionState & { confirmReplace?: true }) | undefined;

/**
 * "Choose this career". Records the signed-in user's choice and opens their learning path on success.
 */
export async function chooseCareer(_prev: ChooseCareerState, formData: FormData): Promise<ChooseCareerState> {
  const { c } = await getCareerT();
  if (v3Disabled()) return { error: c.common.notReady };
  const { profile } = await requireUser();
  if (profile.role === "employer") return { error: c.common.errGeneric };

  const id = formData.get("job_profile_id");
  if (!isUuid(id)) return { error: c.careers.errNotFound };
  const job = await loadJobProfile(id);
  if (!job || job.source !== "role") return { error: c.careers.errNotFound };

  const replace = formData.get("replace") === "1";
  const result = await startPathForJob(job.id, replace ? { replace: true } : undefined);
  if (!result.ok) {
    if (result.reason === "confirm-replace") return { error: result.message, confirmReplace: true };
    if (result.reason === "not-found") return { error: c.careers.errNotFound };
    return { error: result.message ?? (result.reason === "not-ready" ? c.common.notReady : c.common.errGeneric) };
  }
  revalidatePath("/career");
  redirect("/path");
}

/**
 * The user's own dream, typed as free text, becomes a role profile: moderated first, requirements from the AI (or a
 * built-in role that matches, or none), saved as a shared `job_profiles` role and added to this user's goals.
 * A role that is already saved with its requirements is reused as it is: no AI call and no quota (requirements are
 * extracted once per job and cached on `job_profiles`). A new role takes AI quota, which also keeps the number of
 * saved roles bounded.
 */
export async function addDreamCareer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { lang, t, c } = await getCareerT();
  if (v3Disabled()) return { error: c.common.notReady };
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "employer") return { error: c.common.errGeneric };

  const dream = str(formData, "dream", MAX_DREAM_LENGTH);
  if (dream.length < 3) return { error: c.careers.dream.errShort };
  const blocked = await moderationError(t, [dream]);
  if (blocked) return { error: blocked };

  const title = cleanText(dream, MAX_ROLE_TITLE);
  const level = guessLevel(dream);
  const existing = await findRoleProfile({ title, level });

  const own = await loadOwnRoles(supabase, user.id);
  if (existing && own.roles.some((r) => r.id === existing.id)) return { ok: true, message: c.careers.dream.added }; // already a goal
  if (own.roles.length >= MAX_OWN_ROLES) return { error: c.careers.dream.errTooMany };

  let saved = existing && existing.requirements.length > 0 ? existing : null;
  if (!saved) {
    const quota = await takeAiQuota(supabase, user.id, "career_dream", t);
    if (!quota.ok) return { error: quota.message };

    let requirements = await extractRequirements({ title, description: null, level, lang });
    if (requirements.length === 0) requirements = fallbackRoleForDream(dream, lang)?.requirements ?? [];
    saved = await saveJobProfile({ source: "role", title, company: null, city: null, url: null, level, requirements });
  }
  if (!saved) return { error: c.common.notReady };
  const marked = await markRoleInterest(user.id, saved.id, "added");
  if (marked !== "ok") return { error: marked === "not-ready" ? c.common.notReady : c.common.errGeneric };

  revalidatePath("/career");
  return { ok: true, message: c.careers.dream.added };
}
