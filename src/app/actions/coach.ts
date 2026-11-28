"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { generateMentorReview } from "@/lib/ai/mentor";
import { takeAiQuota } from "@/lib/ai/usage";
import {
  buildMentorInput,
  fallbackMentorReview,
  reuseAttemptReview,
  type MentorReviewResult,
} from "@/lib/coach/mentor";
import { normalizeSkill } from "@/lib/contracts";
import { isLearnerRole } from "@/lib/coach/roles";
import { isV3Enabled } from "@/lib/contracts/flags";
import type { Dict, Lang } from "@/lib/i18n/dictionaries";
import { getT } from "@/lib/i18n/server";
import { ExerciseQuestionSchema, AttemptResultsSchema } from "@/lib/learn/content";
import { exerciseForClient } from "@/lib/learn/questions";
import { clientQuestionKinds } from "@/lib/mobile-context";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const concepts = z.array(z.object({
  tag: z.string().min(1),
  label: z.string().min(1),
  skill: z.string().transform(normalizeSkill),
})).catch([]);
const sections = z.array(z.object({ heading: z.string(), body: z.string() })).catch([]);
const exercise = z.array(ExerciseQuestionSchema).catch([]);
const results = AttemptResultsSchema.catch([]);

type Target = { kind: "attempt" | "lesson"; id: string };
type Context = { supabase: SupabaseClient; userId: string; lang: Lang; t: Dict };
type ReviewRow = { summary: string; strengths: string[]; weak_concepts: string[]; next_action: string };

const pendingAttempts = new Map<string, Promise<MentorReviewResult>>();

function missingTable(error: { code: string } | null) {
  return error?.code === "PGRST205" || error?.code === "42P01";
}

function activityUnavailable(t: Dict): MentorReviewResult {
  return {
    ok: true,
    source: "fallback",
    review: { summary: t.coach.notReady, strengths: [], weakConcepts: [], nextAction: t.coach.recallConcept },
  };
}

async function readAttemptReview({ supabase, userId }: Context, attemptId: string, lessonId: string) {
  const { data, error } = await supabase.from("mentor_reviews")
    .select("summary, strengths, weak_concepts, next_action")
    .eq("user_id", userId)
    .eq("lesson_id", lessonId)
    .eq("attempt_id", attemptId)
    .maybeSingle<ReviewRow>();

  const review = data && {
    summary: data.summary,
    strengths: data.strengths,
    weakConcepts: data.weak_concepts,
    nextAction: data.next_action,
  };
  return { review, error };
}

async function reviewActivity(context: Context, target: Target): Promise<MentorReviewResult> {
  const { supabase, userId, lang, t } = context;
  const attemptId = target.kind === "attempt" ? target.id : null;
  let lessonId = target.id;
  let attempt = null;

  if (attemptId) {
    const { data, error } = await supabase.from("lesson_attempts")
      .select("lesson_id, results")
      .eq("id", attemptId)
      .eq("user_id", userId)
      .maybeSingle();
    if (missingTable(error)) return activityUnavailable(t);
    if (error) return { ok: false, error: t.coach.readError };
    if (!data) return { ok: false, error: t.coach.notYours };
    lessonId = data.lesson_id;
    attempt = { results: results.parse(data.results) };
  }

  const { data: lesson, error: lessonError } = await supabase.from("path_lessons")
    .select("concepts, lesson_content")
    .eq("id", lessonId)
    .eq("user_id", userId)
    .maybeSingle();
  if (missingTable(lessonError)) return activityUnavailable(t);
  if (lessonError) return { ok: false, error: t.coach.readError };
  if (!lesson) return { ok: false, error: t.coach.notYours };

  const storedConcepts = concepts.parse(lesson.concepts);
  const lessonData = {
    concepts: storedConcepts.length > 0 ? storedConcepts : concepts.parse(lesson.lesson_content?.concepts),
    sections: sections.parse(lesson.lesson_content?.sections),
  };

  if (attempt && clientQuestionKinds() === "closed") {
    const all = exercise.parse(lesson.lesson_content?.exercise);
    const visible = new Set(exerciseForClient(all, "closed").map(({ id }) => id));
    const hidden = new Set(all.filter(({ id }) => !visible.has(id)).map(({ id }) => id));
    const filtered = attempt.results.filter(({ questionId, response }) => !hidden.has(questionId) && response === undefined);
    if (filtered.length !== attempt.results.length) {
      // A review saved for the full attempt may discuss questions absent from this client's exercise.
      const input = buildMentorInput({ lesson: lessonData, tutorMessages: [], attempt: { results: filtered } });
      return { ok: true, source: "fallback", review: fallbackMentorReview(input, lang) };
    }
  }

  const saved = attemptId ? await readAttemptReview(context, attemptId, lessonId) : null;
  if (saved?.review) {
    const exerciseInput = buildMentorInput({ lesson: lessonData, tutorMessages: [], attempt });
    const reused = reuseAttemptReview(saved.review, exerciseInput);
    if (reused) return reused;
  }

  const [progress, messages] = await Promise.all([
    supabase.from("lesson_progress")
      .select("time_spent_s, replays")
      .eq("user_id", userId)
      .eq("lesson_id", lessonId)
      .maybeSingle(),
    supabase.from("tutor_messages")
      .select("message_content")
      .eq("user_id", userId)
      .eq("lesson_id", lessonId)
      .eq("message_role", "user")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(10),
  ]);
  const input = buildMentorInput({
    lesson: lessonData,
    progress: progress.data && { timeSpentS: progress.data.time_spent_s, replays: progress.data.replays },
    tutorMessages: (messages.data ?? []).reverse().map(({ message_content }) => ({
      role: "user",
      content: message_content,
    })),
    attempt,
  });
  const fallback = { ok: true, review: fallbackMentorReview(input, lang), source: "fallback" } as const;

  if ([saved?.error, progress.error, messages.error].some((error) => missingTable(error ?? null))) {
    return fallback;
  }
  if (saved?.error || progress.error || messages.error) return { ok: false, error: t.coach.readError };

  try {
    const quota = await takeAiQuota(supabase, userId, "mentor", t);
    const generated = quota.ok ? await generateMentorReview(input, lang) : null;
    const review = generated ?? fallback.review;
    // A lesson review has no unique attempt key, so only real AI reviews are saved: repeated calls
    // after the quota is used up must not keep adding fallback rows.
    if (!attemptId && !generated) return fallback;
    const { error } = await createAdminClient().from("mentor_reviews").insert({
      user_id: userId,
      lesson_id: lessonId,
      attempt_id: attemptId,
      summary: review.summary,
      strengths: review.strengths,
      weak_concepts: review.weakConcepts,
      next_action: review.nextAction,
    });
    // Another server instance may have written the canonical review while the model was running.
    if (attemptId && error?.code === "23505") {
      const winner = await readAttemptReview(context, attemptId, lessonId);
      return reuseAttemptReview(winner.review, input) ?? fallback;
    }
    if (error || !generated) return fallback;
    return attemptId ? reuseAttemptReview(generated, input) ?? fallback : { ok: true, review, source: "ai" };
  } catch {
    return fallback;
  }
}

async function reviewTarget(target: Target): Promise<MentorReviewResult> {
  const { lang, t } = await getT();
  if (!isV3Enabled()) return { ok: false, error: t.coach.notAvailable };

  const { supabase, user, profile } = await requireUser();
  if (!isLearnerRole(profile.role)) return { ok: false, error: t.coach.notAvailable };
  if (typeof target.id !== "string" || !uuid.test(target.id)) return { ok: false, error: t.coach.notYours };
  const context = { supabase, userId: user.id, lang, t };
  if (target.kind === "lesson") return reviewActivity(context, target);

  const key = `${user.id}:${target.id.toLowerCase()}:${clientQuestionKinds()}`;
  const pending = pendingAttempts.get(key);
  if (pending) return pending;

  const review = reviewActivity(context, target);
  pendingAttempts.set(key, review);
  try {
    return await review;
  } finally {
    pendingAttempts.delete(key);
  }
}

/** Review the caller's saved exercise attempt. Call after finishExercise has saved the attempt. */
export async function reviewAttempt(attemptId: string): Promise<MentorReviewResult> {
  return reviewTarget({ kind: "attempt", id: attemptId });
}

/** Review a plain lesson after its progress and tutor activity have been saved. */
export async function reviewLesson(lessonId: string): Promise<MentorReviewResult> {
  return reviewTarget({ kind: "lesson", id: lessonId });
}
