"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { csv, str, type ActionState } from "@/lib/form";
import { syncProfileSkills } from "@/lib/skills";
import { takeAiQuota } from "@/lib/ai/usage";
import { generatePath, MAX_DREAM_LENGTH } from "@/lib/ai/path";
import { replacePath } from "@/lib/paths";
import { OPEN_TO_OPTIONS } from "@/lib/types";

function openTo(formData: FormData): string[] {
  return formData
    .getAll("open_to")
    .filter((v): v is string => typeof v === "string" && (OPEN_TO_OPTIONS as readonly string[]).includes(v));
}

export async function completeOnboarding(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();

  const full_name = str(formData, "full_name", 80) || profile.full_name;
  if (full_name.length < 2) return { error: "Enter your name." };

  const base = {
    full_name,
    city: str(formData, "city", 80),
    headline: str(formData, "headline", 120),
    bio: str(formData, "bio", 1000),
    declared_skills: csv(str(formData, "skills", 600)),
    onboarded: true,
  };

  if (profile.role === "employer") {
    const company_name = str(formData, "company_name", 100);
    if (!company_name) return { error: "Enter your company or organisation name." };
    const { error } = await supabase
      .from("profiles")
      .update({ ...base, company_name, declared_skills: [] })
      .eq("id", user.id);
    if (error) return { error: "Could not save your profile. Try again." };
    revalidatePath("/", "layout"); // refresh the nav for the new role
    redirect("/dashboard");
  }

  if (profile.role === "experienced") {
    const skills = base.declared_skills;
    if (skills.length === 0) return { error: "Add at least one key skill." };
    const { error } = await supabase
      .from("profiles")
      .update({ ...base, open_to: openTo(formData) })
      .eq("id", user.id);
    if (error) return { error: "Could not save your profile. Try again." };
    await syncProfileSkills(supabase, user.id);
    revalidatePath("/", "layout"); // refresh the nav for the new role
    redirect("/dashboard");
  }

  // youth: needs a dream, which becomes the first career path
  const dream = str(formData, "dream", MAX_DREAM_LENGTH);
  if (dream.length < 3) return { error: "Tell us your dream career, for example “graphic designer”." };

  // Build the path first, and only then mark onboarding done, so a failure never leaves
  // someone "onboarded" without a path.
  const quota = await takeAiQuota(supabase, user.id, "path");
  if (!quota.ok) return { error: quota.message };
  const { steps, usedFallback } = await generatePath(dream);
  const saved = await replacePath(supabase, user.id, dream, steps);
  if (!saved.ok) return { error: saved.message };

  const { error } = await supabase.from("profiles").update(base).eq("id", user.id);
  if (error) return { error: "Could not save your profile. Try again." };
  await syncProfileSkills(supabase, user.id);
  revalidatePath("/", "layout"); // refresh the nav for the new role
  redirect(usedFallback ? "/path?notice=fallback" : "/path");
}

export async function updateSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const update: Record<string, unknown> = {
    full_name: str(formData, "full_name", 80) || profile.full_name,
    city: str(formData, "city", 80),
    headline: str(formData, "headline", 120),
    bio: str(formData, "bio", 1000),
    declared_skills: csv(str(formData, "skills", 600)),
  };
  if (profile.role === "employer") update.company_name = str(formData, "company_name", 100);
  if (profile.role === "experienced") update.open_to = openTo(formData);
  if (profile.role !== "employer") update.is_discoverable = formData.get("is_discoverable") === "on";

  const { error } = await supabase.from("profiles").update(update).eq("id", user.id);
  if (error) return { error: "Could not save your settings. Try again." };
  await syncProfileSkills(supabase, user.id);
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}
