"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { csv, httpUrlOrNull, str, type ActionState } from "@/lib/form";
import { syncProfileSkills } from "@/lib/skills";
import { takeAiQuota } from "@/lib/ai/usage";
import { generateCv } from "@/lib/ai/cv";
import type { Achievement, CvBullet } from "@/lib/types";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function generateCvAction(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "employer") return { error: "CVs are for job seekers." };

  const { data: achievements } = await supabase
    .from("achievements")
    .select("*")
    .eq("user_id", user.id)
    .order("achieved_on", { ascending: false })
    .returns<Achievement[]>();
  if (!achievements || achievements.length === 0) {
    return { error: "Log at least one achievement first, or answer the questions below." };
  }

  const quota = await takeAiQuota(supabase, user.id, "cv");
  if (!quota.ok) return { error: quota.message };

  const { data: path } = await supabase.from("paths").select("dream").eq("user_id", user.id).maybeSingle();
  const { cv, usedFallback } = await generateCv(profile, path?.dream ?? null, achievements);

  const { error } = await supabase.from("cvs").upsert({
    user_id: user.id,
    summary: cv.summary,
    bullets: cv.bullets,
    skills: cv.skills,
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: "Could not save your CV. Try again." };

  revalidatePath("/cv");
  return {
    ok: true,
    message: usedFallback
      ? "The AI is busy, so we built a simple CV from your own words. You can edit it."
      : "CV generated. Review and edit it before you share it.",
  };
}

export async function saveCvAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const summary = str(formData, "summary", 600);
  if (summary.length < 10) return { error: "Write a short summary (at least 10 characters)." };

  const { data: own } = await supabase.from("achievements").select("id").eq("user_id", user.id);
  const ownIds = new Set((own ?? []).map((a) => a.id as string));

  const ids = formData.getAll("bullet_id").map(String);
  const texts = formData.getAll("bullet_text").map((t) => String(t).trim().slice(0, 220));
  const bullets: CvBullet[] = [];
  ids.forEach((id, i) => {
    if (ownIds.has(id) && texts[i]) bullets.push({ achievement_id: id, text: texts[i] });
  });

  const { error } = await supabase.from("cvs").upsert({
    user_id: user.id,
    summary,
    bullets,
    skills: csv(str(formData, "skills", 600), 20),
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: "Could not save your CV. Try again." };
  revalidatePath("/cv");
  return { ok: true, message: "CV saved." };
}

/** For users with nothing logged yet: three guided questions become their first achievements. */
export async function guidedAnswersAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "employer") return { error: "CVs are for job seekers." };

  const rows = (["school", "help", "proud"] as const)
    .map((k) => str(formData, k, 200))
    .filter((v) => v.length >= 3)
    .map((title) => ({ user_id: user.id, title, description: "", skills: [] as string[], proof_url: httpUrlOrNull("") }));

  if (rows.length === 0) return { error: "Answer at least one question." };
  const { error } = await supabase.from("achievements").insert(rows);
  if (error) return { error: "Could not save your answers. Try again." };
  await syncProfileSkills(supabase, user.id);
  revalidatePath("/cv");
  revalidatePath("/log");
  return { ok: true, message: "Saved as your first achievements. Now generate your CV." };
}
