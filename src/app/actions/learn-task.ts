"use server";

import { gradeTaskAnswer } from "@/lib/ai/task-grade";
import { takeAiQuota } from "@/lib/ai/usage";
import { isLearnerRole } from "@/lib/coach/roles";
import { isV3Enabled } from "@/lib/contracts/flags";
import type { Lang } from "@/lib/i18n/dictionaries";
import { learnTaskCopy } from "@/lib/i18n/learn-task";
import { getT } from "@/lib/i18n/server";
import type { GradeTaskResult } from "@/lib/learn/api";
import { parseLessonContent } from "@/lib/learn/content";
import { isLessonId } from "@/lib/learn/exercise";
import { QUESTION_LIMITS, validExerciseText } from "@/lib/learn/questions";
import { openModelAnswer, sealTaskGrade } from "@/lib/learn/task-seal";
import { moderationError } from "@/lib/moderation";
import { requireUser } from "@/lib/session";

/** Check a written task and issue a grade the finish action can verify without a model call. */
export async function gradeTask(lessonId: string, questionId: string, answer: string): Promise<GradeTaskResult> {
  const { lang, t } = await getT();
  const copy = learnTaskCopy[lang];
  if (!isV3Enabled()) return { ok: false, reason: "off", error: copy.off };
  const { supabase, user, profile } = await requireUser();

  const notFound = { ok: false, reason: "not_found", error: copy.notFound } as const;
  const unavailable = { ok: false, reason: "ai_unavailable", error: copy.unavailable } as const;
  if (!isLearnerRole(profile.role) || !isLessonId(lessonId) ||
    typeof questionId !== "string" || !questionId.length || questionId.length > 20) return notFound;
  if (!validExerciseText(answer, QUESTION_LIMITS.taskAnswer) || !answer.trim()) {
    return { ok: false, reason: "invalid", error: copy.invalidAnswer(QUESTION_LIMITS.taskAnswer) };
  }

  try {
    const { data, error } = await supabase.from("path_lessons").select("lang, lesson_content")
      .eq("id", lessonId).eq("user_id", user.id).maybeSingle<{ lang: Lang; lesson_content: unknown }>();
    if (error) return unavailable;
    const content = parseLessonContent(data?.lesson_content);
    const question = content?.exercise.find((entry) => entry.id === questionId);
    if (!data || question?.kind !== "task") return notFound;

    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) return unavailable;
    const audience = { userId: user.id, lessonId, questionId };
    const modelAnswer = "modelAnswer" in question ? question.modelAnswer : openModelAnswer(question.sealedModelAnswer, audience, secret);

    const quota = await takeAiQuota(supabase, user.id, "task_grade", t);
    if (!quota.ok) return { ok: false, reason: "quota", error: quota.message };
    const blocked = await moderationError(t, [answer]);
    if (blocked) return { ok: false, reason: "invalid", error: blocked };
    const grade = await gradeTaskAnswer(question, answer, data.lang);
    if (!grade) return unavailable;

    const seal = sealTaskGrade({ ...audience, answer }, grade.score, secret);
    return { ok: true, grade: { ...grade, modelAnswer }, seal };
  } catch {
    return unavailable;
  }
}
