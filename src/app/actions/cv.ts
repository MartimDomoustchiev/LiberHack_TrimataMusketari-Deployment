"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { csv, httpUrlOrNull, str, type ActionState } from "@/lib/form";
import { syncProfileSkills } from "@/lib/skills";
import { importLinkedIn } from "@/app/actions/career-linkedin";
import { claudeModelFor } from "@/lib/ai/claude";
import { generateCv } from "@/lib/ai/cv";
import { createAdminClient } from "@/lib/supabase/admin";
import { CV_UPLOAD_LIMIT, CV_UPLOAD_MAX_BYTES, CV_UPLOAD_TEXT_MAX, kindFromName, looksLike } from "@/lib/cv-upload/files";
import { docxText } from "@/lib/cv-upload/extract";
import { moderationError } from "@/lib/moderation";
import type { Achievement, CvBullet } from "@/lib/types";

/** A CV is written by Claude (Haiku 5.5, high effort) at most this many times a day per person. */
const CV_GENERATIONS_PER_DAY = 3;

/**
 * Writes the CV with Claude from the achievements the person ticked (all of them when none is ticked) and the profile.
 * Each try is counted in ai_usage when it starts and given back when it fails, so only real CVs use up the 3 a day.
 */
export async function generateCvAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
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
  const ticked = new Set(formData.getAll("include").map(String));
  const chosen = ticked.size > 0 ? achievements.filter((a) => ticked.has(a.id)) : achievements;
  if (chosen.length === 0) return { error: t.cv.err.noAchievements };

  if (!claudeModelFor("cv")) return { error: t.cv.err.aiNotConfigured };

  const admin = createAdminClient();
  const { data: reserved, error: reserveError } = await admin
    .from("ai_usage")
    .insert({ user_id: user.id, route: "cv" })
    .select("id")
    .single<{ id: number }>();
  if (reserveError || !reserved) return { error: t.cv.err.save };
  const giveBack = async () => {
    await admin.from("ai_usage").delete().eq("id", reserved.id);
  };

  const { count } = await admin
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("route", "cv")
    .gte("called_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  if ((count ?? 0) > CV_GENERATIONS_PER_DAY) {
    await giveBack();
    return { error: t.cv.err.dailyLimit };
  }

  const { data: path } = await supabase.from("paths").select("dream").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  const { cv, usedFallback } = await generateCv(profile, path?.dream ?? null, chosen, t);
  if (usedFallback) {
    await giveBack();
    return { error: t.cv.err.aiBusy };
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
  return { ok: true, message: t.cv.generated };
}

/**
 * Reads the person's verified LinkedIn profile into their data for the CV: the same import as on the career page, with
 * the person's own consent. Needs the LinkedIn link to be confirmed (src/app/actions/linkedin.ts).
 */
export async function importCvFromLinkedin(prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const { t } = await getT();
  const { data } = await supabase.rpc("my_linkedin");
  const row = (data as { username: string | null; verified_at: string | null }[] | null)?.[0];
  if (!row?.username || !row.verified_at) return { error: t.cv.linkedinNotLinked };

  const input = new FormData();
  input.set("linkedin_url", `https://www.linkedin.com/in/${row.username}`);
  input.set("consent", formData.get("consent") === "on" ? "on" : "");
  const result = await importLinkedIn(prev, input);
  if (result?.ok) revalidatePath("/cv");
  return result;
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

/**
 * A file for the CV: TXT, DOCX or PDF (the name and the content must both match, at most 5 MB, at most 5 files). Only the
 * text is kept. PDF cannot be read until its reader is installed, so it is refused with a message for now.
 */
export async function uploadCvFile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const C = t.cv;
  if (profile.role === "employer") return { error: C.err.employer };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: C.fileNone };
  if (file.size > CV_UPLOAD_MAX_BYTES) return { error: C.fileTooLarge };
  const kind = kindFromName(file.name);
  if (!kind) return { error: C.fileType };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksLike(kind, bytes)) return { error: C.fileType };
  if (kind === "pdf") return { error: C.filePdfLater };

  const { count } = await supabase.from("cv_uploads").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if ((count ?? 0) >= CV_UPLOAD_LIMIT) return { error: C.fileLimit };

  const text = kind === "txt" ? new TextDecoder().decode(bytes) : docxText(bytes);
  if (!text || !text.trim()) return { error: C.fileEmpty };

  const { error } = await supabase.from("cv_uploads").insert({
    user_id: user.id,
    file_name: file.name.trim().slice(0, 120),
    kind,
    size_bytes: file.size,
    text: text.slice(0, CV_UPLOAD_TEXT_MAX),
  });
  if (error) return { error: C.fileSave };
  revalidatePath("/cv");
  return { ok: true, message: C.fileSaved };
}

/** Deletes one of the person's uploaded files (its text goes with it). */
export async function deleteCvUpload(id: string): Promise<void> {
  const { supabase, user } = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await supabase.from("cv_uploads").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/cv");
}
