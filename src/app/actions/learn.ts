// owner: Aleksandar, tasks ALE-2b (createLearningPath) and ALE-6 (educateMeForJob)
"use server";

import { revalidatePath } from "next/cache";
import { generateStructured } from "@/lib/ai/claude";
import { takeAiQuota } from "@/lib/ai/usage";
import { compatibility, type JobProfile } from "@/lib/contracts";
import { isV3Enabled } from "@/lib/contracts/flags";
import { str, type ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { englishSearchTitle } from "@/lib/learn/english";
import { mergeGapChapter } from "@/lib/learn/extend";
import { generatePathSkeleton, MAX_TARGET_TITLE, skeletonToRows, targetFromDream } from "@/lib/learn/generate";
import { isNotReady, savePathRows } from "@/lib/learn/save";
import { levelsFromEvidence, targetFromJobRow, type EvidenceRow, type JobProfileRow } from "@/lib/learn/target";
import type { PathTarget } from "@/lib/learn/types";
import { moderationError } from "@/lib/moderation";
import { getOpenAlex } from "@/lib/openalex";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** `confirmReplace`: the user still has a v2 path with steps; call again with `{ replace: true }` after they confirm. */
export type EducateMeForJobResult = { ok: true; addedSteps: number } | { ok: false; error: string; confirmReplace?: true };

/** Start the learner's v3 path for a job, or add a chapter for their current skill gaps. */
export async function educateMeForJob(jobProfileId: string, options?: { replace?: boolean }): Promise<EducateMeForJobResult> {
  const { supabase, user, profile } = await requireUser();
  const { lang, t } = await getT();
  const fail = (error: string): EducateMeForJobResult => ({ ok: false, error });
  if (!isV3Enabled()) return fail(t.learn.create.off);
  if (profile.role === "employer") return fail(t.learn.create.employer);
  if (typeof jobProfileId !== "string" || !UUID.test(jobProfileId)) return fail(t.learn.create.jobNotFound);

  const { data: row, error: jobError } = await supabase.from("job_profiles")
    .select("title, job_level, requirements, job_source, company, city, url")
    .eq("id", jobProfileId).maybeSingle<JobProfileRow & {
      job_source: JobProfile["source"]; company: string | null; city: string | null; url: string | null;
    }>();
  if (jobError) return fail(isNotReady(jobError.code) ? t.learn.create.notReady : t.learn.voice.job.saveError);
  const target = targetFromJobRow(row);
  if (!row || !target) return fail(t.learn.create.jobNotFound);

  const { data: path, error: pathError } = await supabase.from("paths")
    .select("id").eq("user_id", user.id).maybeSingle();
  if (pathError) return fail(isNotReady(pathError.code) ? t.learn.create.notReady : t.learn.voice.job.saveError);

  const chaptersQuery = supabase.from("path_chapters").select("id").eq("user_id", user.id).limit(1);
  const { data: chapters, error: chaptersError } = await (path ? chaptersQuery.eq("path_id", path.id) : chaptersQuery);
  if (chaptersError) return fail(isNotReady(chaptersError.code) ? t.learn.create.notReady : t.learn.voice.job.saveError);
  if (!path || !chapters?.length) {
    // A v2 path (steps, no chapters) would be replaced with its progress: ask first (FOLLOWUPS.md #16).
    if (path && options?.replace !== true) {
      const { count, error: stepsError } = await supabase.from("path_steps").select("id", { count: "exact", head: true }).eq("path_id", path.id);
      if (stepsError) return fail(isNotReady(stepsError.code) ? t.learn.create.notReady : t.learn.voice.job.saveError);
      if (count) return { ok: false, error: t.learn.voice.job.confirmReplace, confirmReplace: true };
    }
    const result = await createPathForTarget({ supabase, user, lang, t }, target, jobProfileId);
    return result.ok ? { ok: true, addedSteps: result.addedSteps } : fail(result.error);
  }

  const job: JobProfile = { ...target, id: jobProfileId, source: row.job_source, company: row.company, city: row.city, url: row.url };
  const evidence: EvidenceRow[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from("skill_evidence")
      .select("skill, skill_level, evidence_source, ref_id").eq("user_id", user.id)
      .order("id").range(offset, offset + pageSize - 1).returns<EvidenceRow[]>();
    if (error) return fail(isNotReady(error.code) ? t.learn.create.notReady : t.learn.voice.job.saveError);
    evidence.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  const levels = levelsFromEvidence(evidence);
  const gaps = compatibility(levels, job)?.gaps ?? [];
  if (!gaps.length) {
    revalidatePath("/path");
    return { ok: true, addedSteps: 0 };
  }

  const quota = await takeAiQuota(supabase, user.id, "path_v3", t);
  if (!quota.ok) return fail(quota.message);

  const needs = new Map(gaps.map(({ skill, need }) => [skill, need]));
  const gapTarget: PathTarget = {
    ...target,
    requirements: target.requirements.flatMap((requirement) => {
      const minLevel = needs.get(requirement.skill);
      return minLevel === undefined ? [] : [{ ...requirement, minLevel }];
    }),
  };
  const { skeleton } = await generatePathSkeleton({ target: gapTarget, levels, lang }, { openAlex: getOpenAlex(), generate: generateStructured, englishTitle: englishSearchTitle });
  const rows = skeletonToRows(mergeGapChapter(skeleton, gapTarget, lang), { pathId: path.id, userId: user.id, lang });
  const { error } = await createAdminClient().rpc("append_v3_chapter", {
    p_user: user.id,
    p_path_id: path.id,
    p_chapter: rows.chapters[0],
    p_steps: rows.steps,
    p_lessons: rows.lessons,
  });
  if (error) return fail(isNotReady(error.code) ? t.learn.create.notReady : t.learn.voice.job.saveError);

  revalidatePath("/path");
  return { ok: true, addedSteps: rows.steps.length };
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

  const result = await createPathForTarget({ supabase, user, lang, t }, target, targetJobId);
  return result.ok ? { ok: true, message: result.message } : { error: result.error };
}

type CreateContext = Pick<Awaited<ReturnType<typeof requireUser>>, "supabase" | "user"> & Awaited<ReturnType<typeof getT>>;

async function createPathForTarget(
  { supabase, user, lang, t }: CreateContext,
  target: PathTarget,
  targetJobId: string | null,
): Promise<{ ok: true; message: string; addedSteps: number } | { ok: false; error: string }> {
  const quota = await takeAiQuota(supabase, user.id, "path_v3", t);
  if (!quota.ok) return { ok: false, error: quota.message };

  const { data: evidence } = await supabase
    .from("skill_evidence")
    .select("skill, skill_level, evidence_source, ref_id")
    .eq("user_id", user.id)
    .limit(500);
  const levels = levelsFromEvidence(evidence as EvidenceRow[] | null);

  const result = await generatePathSkeleton({ target, levels, lang }, { openAlex: getOpenAlex(), generate: generateStructured, englishTitle: englishSearchTitle });
  if (result.via === "fallback") {
    // the AI is busy: keep the current path instead of replacing it with the generic one
    const { count } = await supabase.from("paths").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if (count) return { ok: false, error: t.path.err.aiBusy };
  }

  const pathId = crypto.randomUUID();
  const rows = skeletonToRows(result.skeleton, { pathId, userId: user.id, lang });
  const admin = createAdminClient();
  const saved = await savePathRows({ rpc: (fn, args) => admin.rpc(fn, args) }, { userId: user.id, pathId, dream: target.title, targetJobId, rows });
  if (!saved.ok) return { ok: false, error: saved.reason === "not_ready" ? t.learn.create.notReady : t.path.err.save };

  revalidatePath("/path");
  revalidatePath("/dashboard");
  return { ok: true, message: result.via === "fallback" ? t.path.createdFallback : t.path.created, addedSteps: rows.steps.length };
}
