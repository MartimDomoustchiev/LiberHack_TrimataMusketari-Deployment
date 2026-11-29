"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { csv, httpUrlOrNull, str, type ActionState } from "@/lib/form";
import { syncProfileSkills } from "@/lib/skills";
import { takeAiQuota } from "@/lib/ai/usage";
import { generateCv } from "@/lib/ai/cv";
import { moderationError } from "@/lib/moderation";
import type { Achievement, CvBullet } from "@/lib/types";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function generateCvAction(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  if (profile.role === "employer") return { error: t.cv.err.employer };

  const { data: achievements } = await supabase
    .from("achievements")
    .select("*")
    .eq("user_id", user.id)
    .order("achieved_on", { ascending: false })
    .returns<Achievement[]>();
  if (!achievements || achievements.length === 0) {
    return { error: t.cv.err.noAchievements };
  }

  const quota = await takeAiQuota(supabase, user.id, "cv", t);
  if (!quota.ok) return { error: quota.message };

  const { data: path } = await supabase.from("paths").select("dream").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  const { cv, usedFallback } = await generateCv(profile, path?.dream ?? null, achievements, t);
  if (usedFallback) {
    // the AI is busy: keep the CV the person already has
    const { count } = await supabase.from("cvs").select("user_id", { count: "exact", head: true }).eq("user_id", user.id);
    if (count) return { error: t.cv.err.aiBusy };
  }

  const { error } = await supabase.from("cvs").upsert({
    user_id: user.id,
    summary: cv.summary,
    bullets: cv.bullets,
    skills: cv.skills,
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: t.cv.err.save };

  revalidatePath("/cv");
  return { ok: true, message: usedFallback ? t.cv.generatedFallback : t.cv.generated };
}

export async function saveCvAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const { t } = await getT();
  const summary = str(formData, "summary", 600);
  if (summary.length < 10) return { error: t.cv.err.summary };

  const { data: own } = await supabase.from("achievements").select("id").eq("user_id", user.id);
  const ownIds = new Set((own ?? []).map((a) => a.id as string));

  const ids = formData.getAll("bullet_id").map(String);
  const texts = formData.getAll("bullet_text").map((t) => String(t).trim().slice(0, 220));
  const bullets: CvBullet[] = [];
  ids.forEach((id, i) => {
    if (ownIds.has(id) && texts[i]) bullets.push({ achievement_id: id, text: texts[i] });
  });

  const cvSkills = csv(str(formData, "skills", 600), 20);
  const blocked = await moderationError(t, [summary, ...bullets.map((b) => b.text), cvSkills.join(", ")]);
  if (blocked) return { error: blocked };

  const { error } = await supabase.from("cvs").upsert({
    user_id: user.id,
    summary,
    bullets,
    skills: cvSkills,
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: t.cv.err.save };
  revalidatePath("/cv");
  return { ok: true, message: t.cv.cvSaved };
}

/** For users with nothing logged yet: three guided questions become their first achievements. */
export async function guidedAnswersAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  if (profile.role === "employer") return { error: t.cv.err.employer };

  const rows = (["school", "help", "proud"] as const)
    .map((k) => str(formData, k, 200))
    .filter((v) => v.length >= 3)
    .map((title) => ({ user_id: user.id, title, description: "", skills: [] as string[], proof_url: httpUrlOrNull("") }));

  if (rows.length === 0) return { error: t.cv.err.answer };
  const blocked = await moderationError(t, rows.map((r) => r.title));
  if (blocked) return { error: blocked };
  const { error } = await supabase.from("achievements").insert(rows);
  if (error) return { error: t.cv.err.answersSave };
  await syncProfileSkills(supabase, user.id);
  revalidatePath("/cv");
  revalidatePath("/log");
  // the questions disappear once there are achievements, so show the message on the page itself
  redirect("/cv?notice=answers");
}
