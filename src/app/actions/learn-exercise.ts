"use server";

import { revalidatePath } from "next/cache";
import { recordSkillEvidence } from "@/lib/contracts/evidence";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import type { FinishExerciseResult, MarkReadResult } from "@/lib/learn/api";
import { LessonContentSchema, parseLessonContent } from "@/lib/learn/content";
import {
  exerciseSkillEvidence, exerciseXp, finishRpcArgs, isLessonId, lessonSkillEvidence, MAX_READING_SECONDS, MAX_REPLAYS,
  parseExerciseAnswers, parseTaskSeals, scoreExercise, stepIsFinished,
} from "@/lib/learn/exercise";
import { exerciseForClient } from "@/lib/learn/questions";
import { verifyTaskGrade } from "@/lib/learn/task-seal";
import { clientQuestionKinds } from "@/lib/mobile-context";
import { isNotReady } from "@/lib/learn/save";
import { DAILY_QUIZ_XP_CAP } from "@/lib/quiz";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

type PlayerCopy = Awaited<ReturnType<typeof getT>>["t"]["learn"]["player"];
type UserContext = Awaited<ReturnType<typeof requireUser>>;
type Progress = { status: string; time_spent_s: number; replays: number; updated_at: string };
const MAX_PROGRESS_COUNTER = 2 ** 31 - 1; // Postgres int

function dbFailure(code: string | undefined, copy: PlayerCopy, fallback: string) {
  return { ok: false as const, error: isNotReady(code) ? copy.openError.not_ready : fallback };
}

async function loadOwnedLesson(lessonId: string, { supabase, user, profile }: UserContext, copy: PlayerCopy, fallback: string) {
  if (!isV3Enabled()) return { ok: false as const, error: copy.openError.off };
  if (profile.role === "employer") return { ok: false as const, error: copy.employer };
  if (!isLessonId(lessonId)) return { ok: false as const, error: copy.openError.not_found };

  const { data: row, error } = await supabase.from("path_lessons")
    .select("step_id, lesson_content, concepts").eq("id", lessonId).eq("user_id", user.id).maybeSingle();
  if (error) return dbFailure(error.code, copy, fallback);
  if (!row) return { ok: false as const, error: copy.openError.not_found };

  const content = parseLessonContent(row.lesson_content);
  if (!content) return { ok: false as const, error: copy.contentMissing };
  const planned = LessonContentSchema.shape.concepts.safeParse(row.concepts);
  return { ok: true as const, stepId: row.step_id as string, content, concepts: planned.success ? planned.data : content.concepts };
}

/** Score and save the caller's exercise without calling a model. */
export async function finishExercise(lessonId: string, answersJson: string, sealsJson?: string): Promise<FinishExerciseResult> {
  const context = await requireUser();
  const { supabase, user } = context;
  const { t: { learn: { player: copy } } } = await getT();
  const failure = (code?: string) => dbFailure(code, copy, copy.saveFailed);

  try {
    const lesson = await loadOwnedLesson(lessonId, context, copy, copy.saveFailed);
    if (!lesson.ok) return lesson;
    const questions = exerciseForClient(lesson.content.exercise, clientQuestionKinds());
    const answers = parseExerciseAnswers(answersJson, questions);
    if (!answers) return { ok: false, error: copy.invalidAnswers };
    const seals = parseTaskSeals(sealsJson);
    const score = scoreExercise(questions, answers, (questionId, answer) => verifyTaskGrade(seals.get(questionId), {
      userId: user.id, lessonId, questionId, answer,
    }, process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""));
    if (score.total === 0) return { ok: false, error: copy.contentMissing };

    // One transaction: attempt, progress, evidence, step done, replay check and daily XP cap (migration 052).
    const atomic = await createAdminClient().rpc("finish_v3_exercise", finishRpcArgs({
      userId: user.id, lessonId, concepts: lesson.concepts, score, dailyCap: DAILY_QUIZ_XP_CAP,
    }));
    if (!atomic.error) {
      const row = (Array.isArray(atomic.data) ? atomic.data[0] : atomic.data) as { attempt_id?: string; xp?: number } | null;
      if (!row?.attempt_id) return failure();
      revalidatePath("/path");
      revalidatePath("/learn");
      revalidatePath("/dashboard");
      return { ok: true, attemptId: row.attempt_id, ...score, xp: row.xp ?? 0 };
    }
    // Before migration 052 runs: the step-by-step save below. Any other error is a real failure.
    if (!isNotReady(atomic.error.code)) return failure(atomic.error.code);

    const now = new Date();
    const [step, previous, recent, progress, evidence] = await Promise.all([
      supabase.from("path_steps").select("path_id, paths!inner(user_id)")
        .eq("id", lesson.stepId).eq("paths.user_id", user.id).maybeSingle(),
      supabase.from("lesson_attempts").select("id").eq("user_id", user.id).eq("lesson_id", lessonId).limit(1),
      // At most 25 hours back covers Sofia's longest calendar day. Zero-XP attempts don't count toward the cap.
      supabase.from("lesson_attempts").select("xp, created_at").eq("user_id", user.id).gt("xp", 0)
        .gte("created_at", new Date(now.getTime() - 25 * 60 * 60 * 1000).toISOString())
        .lte("created_at", now.toISOString()).order("created_at", { ascending: false }).limit(DAILY_QUIZ_XP_CAP),
      supabase.from("lesson_progress").select("lesson_id", { head: true }).eq("user_id", user.id).eq("lesson_id", lessonId).limit(1),
      supabase.from("skill_evidence").select("skill", { head: true }).eq("user_id", user.id).limit(1),
    ]);
    const readError = step.error ?? previous.error ?? recent.error ?? progress.error ?? evidence.error;
    if (readError) return failure(readError.code);
    if (!step.data) return { ok: false, error: copy.openError.not_found };

    const xp = exerciseXp(score.correct, score.total, Boolean(previous.data?.length), recent.data ?? [], now);
    const admin = createAdminClient();
    const { data: attempt, error: attemptError } = await admin.from("lesson_attempts").insert({
      user_id: user.id, lesson_id: lessonId, ...score, xp, created_at: now.toISOString(),
    }).select("id").single();
    if (attemptError || !attempt) return failure(attemptError?.code);

    try {
      const [done, siblings, recordedEvidence] = await Promise.all([
        admin.from("lesson_progress").upsert({
          user_id: user.id, lesson_id: lessonId, status: "done", updated_at: new Date().toISOString(),
        }, { onConflict: "user_id,lesson_id" }),
        // A single snapshot after the insert includes sibling attempts that recently finished.
        supabase.from("path_lessons").select("id, lesson_attempts(id)")
          .eq("user_id", user.id).eq("step_id", lesson.stepId).eq("lesson_attempts.user_id", user.id)
          .limit(1, { referencedTable: "lesson_attempts" }),
        recordSkillEvidence(user.id, exerciseSkillEvidence(lesson.concepts, score.results, attempt.id)).then(() => true, () => false),
      ]);
      if (siblings.error) return failure(siblings.error.code);
      if (stepIsFinished(siblings.data ?? [])) {
        const { error } = await admin.from("path_steps").update({ done: true })
          .eq("id", lesson.stepId).eq("path_id", step.data.path_id);
        if (error) return failure(error.code);
      }
      if (done.error) return failure(done.error.code);
      if (!recordedEvidence) return failure();
    } finally {
      revalidatePath("/path");
      revalidatePath("/learn");
      revalidatePath("/dashboard");
    }

    return { ok: true, attemptId: attempt.id, ...score, xp };
  } catch {
    return failure();
  }
}

/** Add reading activity and preserve progress saved by the exercise and voice controls. */
export async function markLessonRead(lessonId: string, timeSpentS: number, replays: number): Promise<MarkReadResult> {
  const context = await requireUser();
  const { supabase, user } = context;
  const { t: { learn: { player: copy } } } = await getT();
  const failure = (code?: string) => dbFailure(code, copy, copy.readFailed);

  try {
    const lesson = await loadOwnedLesson(lessonId, context, copy, copy.readFailed);
    if (!lesson.ok) return lesson;
    if (!Number.isFinite(timeSpentS) || !Number.isFinite(replays)) return { ok: false, error: copy.invalidReading };
    const seconds = Math.max(0, Math.min(MAX_READING_SECONDS, Math.trunc(timeSpentS)));
    const replayCount = Math.max(0, Math.min(MAX_REPLAYS, Math.trunc(replays)));
    const refId = lessonId.toLowerCase(); // Evidence references are text while the lesson key is a UUID.
    const admin = createAdminClient();

    // Retry a lost write if a voice save, read, or exercise updated the row while we were reading it.
    for (let i = 0; i < 4; i++) {
      const { data: current, error } = await supabase.from("lesson_progress").select("status, time_spent_s, replays, updated_at")
        .eq("user_id", user.id).eq("lesson_id", lessonId).maybeSingle<Progress>();
      if (error) return failure(error.code);

      let firstRead = current?.status !== "read" &&
        (current?.status !== "done" || (current.time_spent_s === 0 && current.replays === 0));
      if (firstRead) {
        const existing = await supabase.from("skill_evidence").select("skill").eq("user_id", user.id)
          .eq("evidence_source", "lesson").eq("ref_id", refId).limit(1);
        if (existing.error) return failure(existing.error.code);
        firstRead = !existing.data?.length;
      }

      const values = {
        status: current?.status === "done" ? "done" : "read",
        time_spent_s: Math.min(MAX_PROGRESS_COUNTER, (current?.time_spent_s ?? 0) + seconds),
        replays: Math.min(MAX_PROGRESS_COUNTER, (current?.replays ?? 0) + replayCount),
        updated_at: new Date().toISOString(),
      };
      const write = current
        ? admin.from("lesson_progress").update(values).eq("user_id", user.id).eq("lesson_id", lessonId)
          .eq("status", current.status).eq("time_spent_s", current.time_spent_s).eq("replays", current.replays).eq("updated_at", current.updated_at)
        : admin.from("lesson_progress").upsert({ user_id: user.id, lesson_id: lessonId, ...values }, {
          onConflict: "user_id,lesson_id", ignoreDuplicates: true,
        });
      const saved = await write.select("lesson_id").maybeSingle();
      if (saved.error) return failure(saved.error.code);
      if (!saved.data) continue;

      revalidatePath("/path");
      if (firstRead) await recordSkillEvidence(user.id, lessonSkillEvidence(lesson.concepts, refId));
      return { ok: true };
    }
  } catch {
    return failure();
  }
  return failure();
}
