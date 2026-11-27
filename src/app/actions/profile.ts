"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { csv, str, type ActionState } from "@/lib/form";
import { syncProfileSkills } from "@/lib/skills";
import { takeAiQuota } from "@/lib/ai/usage";
import { fallbackPath, generatePath, MAX_DREAM_LENGTH } from "@/lib/ai/path";
import { replacePath } from "@/lib/paths";
import { OPEN_TO_OPTIONS, type Profile } from "@/lib/types";
import { getT } from "@/lib/i18n/server";
import { moderationError } from "@/lib/moderation";
import { checkFullName, cleanName } from "@/lib/names";

function openTo(formData: FormData): string[] {
  return formData
    .getAll("open_to")
    .filter((v): v is string => typeof v === "string" && (OPEN_TO_OPTIONS as readonly string[]).includes(v));
}

/** The verification note is only saved once the verification migration has added the column. */
function verificationNote(profile: Profile, formData: FormData): Record<string, string> {
  return "verification_note" in profile && profile.role !== "youth" ? { verification_note: str(formData, "verification_note", 300) } : {};
}

export async function completeOnboarding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();

  const full_name = cleanName(str(formData, "full_name", 80) || profile.full_name);
  const nameCheck = checkFullName(full_name);
  if (nameCheck !== "ok") return { error: nameCheck === "words" ? t.profileActions.errNameWords : t.profileActions.errNameLetters };
  const blockedProfile = await moderationError(t, [
    full_name,
    str(formData, "city", 80),
    str(formData, "headline", 120),
    str(formData, "bio", 1000),
    str(formData, "skills", 600),
    str(formData, "company_name", 100),
    str(formData, "dream", MAX_DREAM_LENGTH),
    str(formData, "verification_note", 300),
  ]);
  if (blockedProfile) return { error: blockedProfile };

  const base = {
    full_name,
    city: str(formData, "city", 80),
    headline: str(formData, "headline", 120),
    bio: str(formData, "bio", 1000),
    declared_skills: csv(str(formData, "skills", 600)),
    onboarded: true,
    ...verificationNote(profile, formData),
  };

  if (profile.role === "employer") {
    const company_name = str(formData, "company_name", 100);
    if (!company_name) return { error: t.profileActions.errCompany };
    const { error } = await supabase
      .from("profiles")
      .update({ ...base, company_name, declared_skills: [] })
      .eq("id", user.id);
    if (error) return { error: t.profileActions.errSave };
    revalidatePath("/", "layout"); // refresh the nav for the new role
    redirect("/dashboard");
  }

  if (profile.role === "experienced") {
    if (base.declared_skills.length === 0) return { error: t.profileActions.errSkill };
    const { error } = await supabase
      .from("profiles")
      .update({ ...base, open_to: openTo(formData) })
      .eq("id", user.id);
    if (error) return { error: t.profileActions.errSave };
    await syncProfileSkills(supabase, user.id);
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }

  // youth: needs a dream, which becomes the first career path
  const dream = str(formData, "dream", MAX_DREAM_LENGTH);
  if (dream.length < 3) return { error: t.profileActions.errDream };

  // Build the path first, and only then mark onboarding done, so a failure never leaves
  // someone "onboarded" without a path.
  const quota = await takeAiQuota(supabase, user.id, "path", t);
  const { steps, usedFallback } = quota.ok ? await generatePath(dream, t) : { steps: fallbackPath(dream, t), usedFallback: true };
  const saved = await replacePath(supabase, user.id, dream, steps);
  if (!saved.ok) return { error: t.profileActions.errSave };

  const { error } = await supabase.from("profiles").update(base).eq("id", user.id);
  if (error) return { error: t.profileActions.errSave };
  await syncProfileSkills(supabase, user.id);
  revalidatePath("/", "layout");
  redirect(usedFallback ? "/path?notice=fallback" : "/path");
}

/** Changes only the name (its own box in Settings). A verified employer or mentor must be verified again, as with any identity change. */
export async function changeName(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const full_name = cleanName(str(formData, "full_name", 80));
  const nameCheck = checkFullName(full_name);
  if (nameCheck !== "ok") return { error: nameCheck === "words" ? t.profileActions.errNameWords : t.profileActions.errNameLetters };
  if (full_name === profile.full_name) return { ok: true, message: t.settings.nameSaved };
  const blocked = await moderationError(t, [full_name]);
  if (blocked) return { error: blocked };
  const { error } = await supabase.from("profiles").update({ full_name }).eq("id", user.id);
  if (error) return { error: t.profileActions.errSettings };
  revalidatePath("/", "layout");
  return { ok: true, message: t.settings.nameSaved };
}

export async function updateSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const update: Record<string, unknown> = {
    full_name: str(formData, "full_name", 80) || profile.full_name,
    city: str(formData, "city", 80),
    headline: str(formData, "headline", 120),
    bio: str(formData, "bio", 1000),
    declared_skills: csv(str(formData, "skills", 600)),
    ...verificationNote(profile, formData),
  };
  if (profile.role === "employer") update.company_name = str(formData, "company_name", 100);
  if (profile.role === "experienced") update.open_to = openTo(formData);

  // only texts that changed are checked, so saving an unchanged profile never costs an AI call
  const changed = [
    [update.full_name, profile.full_name],
    [update.city, profile.city],
    [update.headline, profile.headline],
    [update.bio, profile.bio],
    [(update.declared_skills as string[]).join(", "), profile.declared_skills.join(", ")],
    [update.company_name, profile.company_name],
    [update.verification_note, profile.verification_note],
  ]
    .filter(([next, prev]) => typeof next === "string" && next !== (prev ?? ""))
    .map(([next]) => next as string);
  const blocked = await moderationError(t, changed);
  if (blocked) return { error: blocked };
  if (profile.role !== "employer") {
    update.is_discoverable = formData.get("is_discoverable") === "on";
    update.is_anonymous = formData.get("is_anonymous") === "on";
  }

  const { error } = await supabase.from("profiles").update(update).eq("id", user.id);
  if (error) return { error: t.profileActions.errSettings };
  await syncProfileSkills(supabase, user.id);
  revalidatePath("/", "layout");
  return { ok: true, message: t.settings.profileUpdated };
}
