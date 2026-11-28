// owner: Aleksandar, tasks ALE-2b (createLearningPath) and ALE-6 (educateMeForJob)
"use server";

import { revalidatePath } from "next/cache";
import { generateStructured } from "@/lib/ai/claude";
import { takeAiQuota } from "@/lib/ai/usage";
import { isV3Enabled } from "@/lib/contracts/flags";
import { str, type ActionState } from "@/lib/form";
import { getLang, getT } from "@/lib/i18n/server";
import { generatePathSkeleton, MAX_TARGET_TITLE, skeletonToRows, targetFromDream } from "@/lib/learn/generate";
import { isNotReady, savePathRows } from "@/lib/learn/save";
import { levelsFromEvidence, targetFromJobRow, type EvidenceRow, type JobProfileRow } from "@/lib/learn/target";
import type { PathTarget } from "@/lib/learn/types";
import { moderationError } from "@/lib/moderation";
import { getOpenAlex } from "@/lib/openalex";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type EducateMeForJobResult = { ok: true; addedSteps: number } | { ok: false; error: string };

/** Return the learning action's placeholder until the job-to-path flow is ready (Day 0 stub from MAR-0; ALE-6 replaces it). */
export async function educateMeForJob(jobProfileId: string): Promise<EducateMeForJobResult> {
  void jobProfileId;
  const lang = await getLang();
  const error = lang === "bg"
    ? "Обучението за тази позиция още не е достъпно."
    : "Learning for this job is coming soon.";
  return { ok: false, error };
}

/**
 * Creates (or replaces) the signed-in user's v3 learning path (ALE-2b).
 * Form fields: `jobProfileId` (a job_profiles id from the career picker) or `dream` (typed text).
 * OpenAlex sources -> Claude (Gemini if Claude is unavailable) -> sanitized chapters, steps and lessons,
 * saved in one transaction. Like regeneratePath: when the AI is busy and a path exists, the current path stays.
 * The page that uses this action must allow a long run (`export const maxDuration`); see FOLLOWUPS.md #13.
 */
export async function createLearningPath(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { lang, t } = await getT();
  if (!isV3Enabled()) return { error: t.learn.create.off };
  if (profile.role === "employer") return { error: t.learn.create.employer };

  // Nothing is generated (or charged to the AI quota) before the v3 tables exist.
  const { error: tablesError } = await supabase.from("path_chapters").select("id", { head: true, count: "exact" }).limit(1);
  if (tablesError && isNotReady(tablesError.code)) return { error: t.learn.create.notReady };

  let target: PathTarget;
  let targetJobId: string | null = null;
  const jobProfileId = str(formData, "jobProfileId", 64);
  if (jobProfileId) {
    if (!UUID.test(jobProfileId)) return { error: t.learn.create.jobNotFound };
    const { data } = await supabase.from("job_profiles").select("title, job_level, requirements").eq("id", jobProfileId).maybeSingle<JobProfileRow>();
    const fromJob = targetFromJobRow(data);
    if (!fromJob) return { error: t.learn.create.jobNotFound };
    target = fromJob;
    targetJobId = jobProfileId;
  } else {
    const dream = str(formData, "dream", MAX_TARGET_TITLE);
    if (dream.length < 3) return { error: t.path.err.dream };
    const blocked = await moderationError(t, [dream]);
    if (blocked) return { error: blocked };
    target = targetFromDream(dream);
  }

  const quota = await takeAiQuota(supabase, user.id, "path_v3", t);
  if (!quota.ok) return { error: quota.message };

  const { data: evidence } = await supabase
    .from("skill_evidence")
    .select("skill, skill_level, evidence_source, ref_id")
    .eq("user_id", user.id)
    .limit(500);
  const levels = levelsFromEvidence(evidence as EvidenceRow[] | null);

  const result = await generatePathSkeleton({ target, levels, lang }, { openAlex: getOpenAlex(), generate: generateStructured });
  if (result.via === "fallback") {
    // the AI is busy: keep the current path instead of replacing it with the generic one
    const { count } = await supabase.from("paths").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if (count) return { error: t.path.err.aiBusy };
  }

  const pathId = crypto.randomUUID();
  const rows = skeletonToRows(result.skeleton, { pathId, userId: user.id, lang });
  const admin = createAdminClient();
  const saved = await savePathRows({ rpc: (fn, args) => admin.rpc(fn, args) }, { userId: user.id, pathId, dream: target.title, targetJobId, rows });
  if (!saved.ok) return { error: saved.reason === "not_ready" ? t.learn.create.notReady : t.path.err.save };

  revalidatePath("/path");
  revalidatePath("/dashboard");
  return { ok: true, message: result.via === "fallback" ? t.path.createdFallback : t.path.created };
}
