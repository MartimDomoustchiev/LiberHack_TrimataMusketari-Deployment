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
import { getT, type Dict } from "@/lib/i18n/server";
import { moderationError } from "@/lib/moderation";
import { NAME_PART_MAX, checkNameParts, joinName, type NamePart } from "@/lib/names";

function openTo(formData: FormData): string[] {
  return formData
    .getAll("open_to")
    .filter((v): v is string => typeof v === "string" && (OPEN_TO_OPTIONS as readonly string[]).includes(v));
}

/** The verification note is only saved once the verification migration has added the column. */
function verificationNote(profile: Profile, formData: FormData): Record<string, string> {
  return "verification_note" in profile && profile.role !== "youth" ? { verification_note: str(formData, "verification_note", 300) } : {};
}

/** The message for a name part that is not acceptable. */
function nameError(t: Dict, part: NamePart): string {
  return part === "first" ? t.profileActions.errNameFirst : part === "middle" ? t.profileActions.errNameMiddle : t.profileActions.errNameLast;
}

export async function completeOnboarding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();

  const nameCheck = checkNameParts({
    first: str(formData, "first_name", NAME_PART_MAX + 1),
    middle: str(formData, "middle_name", NAME_PART_MAX + 1),
    last: str(formData, "last_name", NAME_PART_MAX + 1),
  });
  if (!nameCheck.ok) return { error: nameError(t, nameCheck.part) };
  const blockedProfile = await moderationError(t, [
    joinName(nameCheck.parts),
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
    first_name: nameCheck.parts.first,
    middle_name: nameCheck.parts.middle,
    last_name: nameCheck.parts.last,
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

/**
 * Changes the whole name at once: first, middle (optional) and last name come from one form in Settings.
 * The database joins the parts into full_name. A verified employer or mentor must be verified again,
 * as with any name change.
 */
export async function changeName(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const check = checkNameParts({
    first: str(formData, "first_name", NAME_PART_MAX + 1),
    middle: str(formData, "middle_name", NAME_PART_MAX + 1),
    last: str(formData, "last_name", NAME_PART_MAX + 1),
  });
  if (!check.ok) return { error: nameError(t, check.part) };
  const { first, middle, last } = check.parts;
  const unchanged =
    first === (profile.first_name ?? "") && middle === (profile.middle_name ?? "") && last === (profile.last_name ?? "");
  if (unchanged) return { ok: true, message: t.settings.nameSaved };
  const blocked = await moderationError(t, [joinName(check.parts)]);
  if (blocked) return { error: blocked };
  const { error } = await supabase
    .from("profiles")
    .update({ first_name: first, middle_name: middle, last_name: last })
    .eq("id", user.id);
  if (error) return { error: t.profileActions.errSettings };
  revalidatePath("/", "layout");
  return { ok: true, message: t.settings.nameSaved };
}

/**
 * Changes ONE field of the profile (headline, city, about, skills, open to, company, verification note).
 * Each has its own bubble in Settings, so only the field that was edited is checked and saved.
 */
export async function changeProfileField(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const field = str(formData, "field", 20);
  const isEmployer = profile.role === "employer";
  const isExperienced = profile.role === "experienced";

  const next: Record<string, unknown> = {};
  let texts: string[] = [];
  let skills = false;

  if (field === "headline") {
    const v = str(formData, "value", 120);
    next.headline = v;
    texts = [v];
  } else if (field === "city") {
    const v = str(formData, "value", 80);
    next.city = v;
    texts = [v];
  } else if (field === "bio") {
    const v = str(formData, "value", 1000);
    next.bio = v;
    texts = [v];
  } else if (field === "skills" && !isEmployer) {
    const list = csv(str(formData, "value", 600));
    if (isExperienced && list.length === 0) return { error: t.profileActions.errSkill };
    next.declared_skills = list;
    texts = [list.join(", ")];
    skills = true;
  } else if (field === "company_name" && isEmployer) {
    const v = str(formData, "value", 100);
    if (!v) return { error: t.profileActions.errCompany };
    next.company_name = v;
    texts = [v];
  } else if (field === "open_to" && isExperienced) {
    next.open_to = openTo(formData);
  } else if (field === "verification_note" && profile.role !== "youth" && "verification_note" in profile) {
    const v = str(formData, "value", 300);
    next.verification_note = v;
    texts = [v];
  } else {
    return { error: t.profileActions.errSettings };
  }

  // an unchanged field is saved without a moderation call (and without a database write)
  const current = profile as unknown as Record<string, unknown>;
  const unchanged = Object.entries(next).every(
    ([k, v]) => JSON.stringify(v) === JSON.stringify(current[k] ?? (Array.isArray(v) ? [] : "")),
  );
  if (unchanged) return { ok: true, message: t.settings.profileUpdated };

  const blocked = await moderationError(t, texts);
  if (blocked) return { error: blocked };

  const { error } = await supabase.from("profiles").update(next).eq("id", user.id);
  if (error) return { error: t.profileActions.errSettings };
  if (skills) await syncProfileSkills(supabase, user.id);
  revalidatePath("/", "layout");
  return { ok: true, message: t.settings.profileUpdated };
}

/** The "discoverable to employers" switch lives in Appearance, so it has its own action. */
export async function updateDiscoverable(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  if (profile.role === "employer") return { error: t.profileActions.errSettings };
  const { error } = await supabase
    .from("profiles")
    .update({ is_discoverable: formData.get("is_discoverable") === "on" })
    .eq("id", user.id);
  if (error) return { error: t.profileActions.errSettings };
  revalidatePath("/", "layout");
  return { ok: true, message: t.settings.profileUpdated };
}
