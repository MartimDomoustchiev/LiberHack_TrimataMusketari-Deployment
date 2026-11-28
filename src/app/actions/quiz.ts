"use server";

import { requireUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { takeAiQuota } from "@/lib/ai/usage";
import { generateQuizLesson } from "@/lib/ai/quiz";
import {
  LESSONS_PER_STEP,
  currentHearts,
  heartsRowAfter,
  lessonXp,
  msUntilNextHeart,
  parseQuestions,
  scoreAnswers,
  sofiaDay,
  type QuizQuestion,
} from "@/lib/quiz";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StartLessonResult =
  | { ok: true; lessonId: string; lessonNo: number; questions: QuizQuestion[]; hearts: number }
  | { ok: false; error: string };

export type FinishLessonResult =
  | { ok: true; correct: number; total: number; xp: number; perfect: boolean; hearts: number }
  | { ok: false; error: string };

async function heartsNow(userId: string) {
  const { data } = await createAdminClient().from("quiz_hearts").select("hearts, updated_at").eq("user_id", userId).maybeSingle();
  const now = new Date();
  return {
    row: data,
    hearts: currentHearts(data?.hearts, data?.updated_at, now),
    waitMs: data ? msUntilNextHeart(data.hearts, data.updated_at, now) : 0,
  };
}

/**
 * Opens lesson `lessonNo` (1-3) of one of the user's own path steps, in the user's language. A lesson is
 * written by the AI once and then reused. Only steps up to the current one and only the lesson after the
 * last finished one can be opened, and only with at least one heart left.
 */
export async function startLesson(stepId: string, lessonNo: number): Promise<StartLessonResult> {
  const { supabase, user, profile } = await requireUser();
  const { lang, t } = await getT();
  const Q = t.quiz;
  if (profile.role !== "youth" || !UUID.test(stepId) || !Number.isInteger(lessonNo) || lessonNo < 1 || lessonNo > LESSONS_PER_STEP) {
    return { ok: false, error: Q.notYours };
  }

  // the step must be the user's own (RLS) and not beyond their current step
  const { data: step } = await supabase
    .from("path_steps")
    .select("id, title, description, position, path_id, paths!inner(user_id, dream)")
    .eq("id", stepId)
    .eq("paths.user_id", user.id)
    .maybeSingle();
  if (!step) return { ok: false, error: Q.notYours };
  const { data: steps } = await supabase.from("path_steps").select("position, done").eq("path_id", step.path_id).order("position");
  const current = (steps ?? []).find((s) => !s.done)?.position ?? Number.POSITIVE_INFINITY;
  if (step.position > current) return { ok: false, error: Q.stepLocked };

  const admin = createAdminClient();
  if (lessonNo > 1) {
    const { data: previous } = await admin
      .from("quiz_lessons")
      .select("id, quiz_attempts(id)")
      .eq("user_id", user.id)
      .eq("step_id", stepId)
      .eq("lesson_no", lessonNo - 1);
    const finished = (previous ?? []).some((l) => Array.isArray(l.quiz_attempts) && l.quiz_attempts.length > 0);
    if (!finished) return { ok: false, error: Q.locked };
  }

  const { hearts, waitMs } = await heartsNow(user.id);
  if (hearts <= 0) return { ok: false, error: Q.noHearts(Math.max(1, Math.ceil(waitMs / 60000))) };

  const { data: existing } = await admin
    .from("quiz_lessons")
    .select("id, questions")
    .eq("step_id", stepId)
    .eq("lesson_no", lessonNo)
    .eq("lang", lang)
    .maybeSingle();
  if (existing) {
    const questions = parseQuestions(existing.questions);
    if (questions.length > 0) return { ok: true, lessonId: existing.id, lessonNo, questions, hearts };
  }

  const quota = await takeAiQuota(supabase, user.id, "quiz", t);
  if (!quota.ok) return { ok: false, error: quota.message };
  const path = Array.isArray(step.paths) ? step.paths[0] : step.paths;
  const questions = await generateQuizLesson(
    { dream: String(path?.dream ?? ""), stepTitle: step.title, stepDescription: step.description ?? "", lessonNo },
    t.ai.language === "Bulgarian" ? "Bulgarian" : "English",
  );
  if (!questions) return { ok: false, error: Q.aiBusy };
  // true/false options always in the user's language, in a fixed order
  const normalized = questions.map((q) => (q.kind === "truefalse" ? { ...q, options: [...Q.trueFalse] } : q));

  const { data: saved, error } = await admin
    .from("quiz_lessons")
    .upsert(
      { user_id: user.id, step_id: stepId, lesson_no: lessonNo, lang, questions: normalized },
      { onConflict: "step_id,lesson_no,lang" },
    )
    .select("id, questions")
    .single();
  if (error || !saved) return { ok: false, error: Q.aiBusy };
  return { ok: true, lessonId: saved.id, lessonNo, questions: parseQuestions(saved.questions), hearts };
}

/**
 * Finishes a lesson. `answersJson` is the list of chosen option indexes. The server scores it against the
 * stored questions (the app's own scoring is never trusted), takes one heart per mistake and awards XP:
 * 5 per correct answer, +10 for a perfect lesson, half for a replay, at most 300 quiz XP a day.
 */
export async function finishLesson(lessonId: string, answersJson: string): Promise<FinishLessonResult> {
  const { user, profile } = await requireUser();
  const { t } = await getT();
  const Q = t.quiz;
  if (profile.role !== "youth" || !UUID.test(lessonId)) return { ok: false, error: Q.notYours };

  let answers: number[];
  try {
    const parsed: unknown = JSON.parse(answersJson);
    if (!Array.isArray(parsed) || !parsed.every((a) => Number.isInteger(a))) throw new Error("bad");
    answers = parsed as number[];
  } catch {
    return { ok: false, error: Q.badAnswers };
  }

  const admin = createAdminClient();
  const { data: lesson } = await admin.from("quiz_lessons").select("id, user_id, questions").eq("id", lessonId).maybeSingle();
  if (!lesson || lesson.user_id !== user.id) return { ok: false, error: Q.notYours };
  const questions = parseQuestions(lesson.questions);
  if (questions.length === 0 || answers.length !== questions.length) return { ok: false, error: Q.badAnswers };

  const correct = scoreAnswers(questions, answers);
  const total = questions.length;

  const [{ count: earlier }, { data: recent }, { row }] = await Promise.all([
    admin.from("quiz_attempts").select("id", { count: "exact", head: true }).eq("lesson_id", lessonId),
    admin
      .from("quiz_attempts")
      .select("xp, created_at")
      .eq("user_id", user.id)
      .gte("created_at", new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString()),
    heartsNow(user.id),
  ]);
  const today = sofiaDay(new Date());
  const earnedToday = (recent ?? []).filter((a) => sofiaDay(a.created_at) === today).reduce((sum, a) => sum + a.xp, 0);
  const xp = lessonXp(correct, total, { replay: (earlier ?? 0) > 0, earnedToday });
  // one heart per mistake, keeping the time already earned toward the next heart
  const next = heartsRowAfter(row?.hearts, row?.updated_at, total - correct);

  const [{ error: attemptError }, { error: heartsError }] = await Promise.all([
    admin.from("quiz_attempts").insert({ user_id: user.id, lesson_id: lessonId, correct, total, xp }),
    admin.from("quiz_hearts").upsert({ user_id: user.id, ...next }),
  ]);
  if (attemptError || heartsError) return { ok: false, error: Q.badAnswers };
  return { ok: true, correct, total, xp, perfect: correct === total, hearts: next.hearts };
}
