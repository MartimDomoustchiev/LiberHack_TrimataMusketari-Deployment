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
import { COMPANY_ABOUT_MAX, isMissingColumn, loadCompanyExtras, normalizeWebsite } from "@/lib/company";
import { NAME_PART_MAX, checkNameParts, joinName, type NamePart } from "@/lib/names";

function openTo(formData: FormData): string[] {
  return formData
    .getAll("open_to")
    .filter((v): v is string => typeof v === "string" && (OPEN_TO_OPTIONS as readonly string[]).includes(v));
}

/** The verification note is only saved once the verification migration has added the column. */
function verificationNote(profile: Profile, formData: FormData): Record<string, string> {
  return "verification_note" in profile && profile.role !== "youth" && formData.has("verification_note") ? { verification_note: str(formData, "verification_note", 300) } : {};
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
 * Saves the whole Profile section at once (one pencil, one Save). Only the texts that changed are checked
 * by moderation, so saving an unchanged profile never costs an AI call.
 */
export async function updateSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const update: Record<string, unknown> = {
    city: str(formData, "city", 80),
    headline: str(formData, "headline", 120),
    bio: str(formData, "bio", 1000),
    declared_skills: csv(str(formData, "skills", 600)),
    ...verificationNote(profile, formData),
  };
  if (profile.role === "employer") {
    const company_name = str(formData, "company_name", 100);
    if (!company_name) return { error: t.profileActions.errCompany };
    update.company_name = company_name;
  }
  if (profile.role === "experienced") {
    if ((update.declared_skills as string[]).length === 0) return { error: t.profileActions.errSkill };
    update.open_to = openTo(formData);
  }

  const current = profile as unknown as Record<string, unknown>;
  const changed = Object.entries(update)
    .filter(([k, v]) => typeof v === "string" && v !== (current[k] ?? ""))
    .map(([, v]) => v as string);
  if (JSON.stringify(update.declared_skills) !== JSON.stringify(profile.declared_skills)) changed.push((update.declared_skills as string[]).join(", "));
  const blocked = await moderationError(t, changed);
  if (blocked) return { error: blocked };

  const { error } = await supabase.from("profiles").update(update).eq("id", user.id);
  if (error) return { error: t.profileActions.errSettings };
  await syncProfileSkills(supabase, user.id);
  revalidatePath("/", "layout");
  return { ok: true, message: t.settings.profileUpdated };
}

/**
 * Adds, changes or removes the person's company (Settings). With a name the person gets "My company" and can post
 * listings (the database checks the same, see employer_ok). Empty name = no company, and its about and website go too.
 * `company_about` and `company_website` are optional and only touched when the form sends them (the phone app's
 * older versions send the name alone). The website must be a plain http(s) link.
 */
export async function changeCompany(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const company = str(formData, "company_name", 100);
  const sendsAbout = formData.has("company_about");
  const sendsWebsite = formData.has("company_website");

  const about = company && sendsAbout ? str(formData, "company_about", COMPANY_ABOUT_MAX) : "";
  const rawWebsite = company && sendsWebsite ? str(formData, "company_website", 400) : "";
  const website = rawWebsite ? normalizeWebsite(rawWebsite) : "";
  if (website === null) return { error: t.settings.companyErrWebsite };

  const update: Record<string, string> = { company_name: company };
  if (!company) {
    // removing the company removes what was said about it
    if (sendsAbout) update.company_about = "";
    if (sendsWebsite) update.company_website = "";
  } else {
    if (sendsAbout) update.company_about = about;
    if (sendsWebsite) update.company_website = website;
  }

  // nothing to do when nothing changed: no moderation call and no database write
  const extras = sendsAbout || sendsWebsite || !company ? await loadCompanyExtras(supabase, user.id) : null;
  const unchanged =
    company === (profile.company_name ?? "").trim() &&
    (!("company_about" in update) || update.company_about === (extras?.about ?? "")) &&
    (!("company_website" in update) || update.company_website === (extras?.website ?? ""));
  if (unchanged) return { ok: true, message: t.settings.companySaved };

  const texts = [company, update.company_about ?? ""].filter(Boolean);
  const blocked = texts.length ? await moderationError(t, texts) : null;
  if (blocked) return { error: blocked };

  const { error } = await supabase.from("profiles").update(update).eq("id", user.id);
  if (error) return { error: isMissingColumn(error) ? t.settings.companyNotReady : t.profileActions.errSettings };
  revalidatePath("/", "layout"); // the menu shows or hides "My company"
  revalidatePath("/internships");
  return { ok: true, message: company ? t.settings.companySaved : t.settings.companyRemoved };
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
