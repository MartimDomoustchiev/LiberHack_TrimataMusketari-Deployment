"use server";

import { generateStructured } from "@/lib/ai/claude";
import { takeAiQuota } from "@/lib/ai/usage";
import type { JobLevel } from "@/lib/contracts";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import type { OpenLessonResult } from "@/lib/learn/api";
import { LessonContentSchema, parseLessonContent } from "@/lib/learn/content";
import { loadLessonContent } from "@/lib/learn/lesson-content";
import { lessonStates, nextLessonId, type LessonActivity, type PathLessonRow } from "@/lib/learn/progress";
import { exerciseForClient } from "@/lib/learn/questions";
import { sealModelAnswer } from "@/lib/learn/task-seal";
import { clientQuestionKinds } from "@/lib/mobile-context";
import { isNotReady } from "@/lib/learn/save";
import { getOpenAlex } from "@/lib/openalex";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type LessonRow = {
  id: string;
  step_id: string;
  title: string;
  concepts: unknown;
  lang: "bg" | "en";
  lesson_content: unknown;
  source_ids: string[];
};
type StepRow = {
  id: string;
  path_id: string;
  chapter_id: string | null;
  title: string;
  description: string;
  paths: { dream: string };
};
type ChapterRow = { id: string; title: string; job_level: JobLevel; test_out: boolean };
type OrderedLessonRow = {
  id: string;
  step_id: string;
  sort_order: number;
  path_steps: { position: number; chapter_id: string | null };
};
type AttemptRow = { lesson_id: string; correct: number; total: number };
type ProgressRow = { lesson_id: string; status: string };

// PostgREST caps a single response. A long attempt history must not hide an earlier completion.
async function readPages<Row>(
  read: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>,
): Promise<Row[] | null> {
  const pageSize = 500;
  const rows: Row[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await read(offset, offset + pageSize - 1);
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

function lessonActivity(attempts: AttemptRow[], progress: ProgressRow[]): Map<string, LessonActivity> {
  const activity = new Map(progress.map(({ lesson_id, status }) =>
    [lesson_id, { attempted: false, perfect: false, read: status === "read" || status === "done" }]));
  for (const { lesson_id, correct, total } of attempts) {
    const prior = activity.get(lesson_id);
    activity.set(lesson_id, { attempted: true, perfect: correct === total || prior?.perfect === true, read: prior?.read === true });
  }
  return activity;
}

/** Load one of the signed-in user's lessons, writing its content the first time it is opened. */
export async function openLesson(lessonId: string): Promise<OpenLessonResult> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const { errors } = t.learn.lesson;
  const fail = (reason: keyof typeof errors): OpenLessonResult => ({ ok: false, reason, error: errors[reason] });
  if (!isV3Enabled()) return fail("off");
  if (profile.role === "employer" || typeof lessonId !== "string" || !UUID.test(lessonId)) return fail("not_found");

  const { data: lesson, error: lessonError } = await supabase.from("path_lessons")
    .select("id, step_id, title, concepts, lang, lesson_content, source_ids")
    .eq("id", lessonId).eq("user_id", user.id).maybeSingle<LessonRow>();
  if (lessonError) return fail("not_ready");
  if (!lesson) return fail("not_found");

  const { data: step, error: stepError } = await supabase.from("path_steps")
    .select("id, path_id, chapter_id, title, description, paths!inner(dream)")
    .eq("id", lesson.step_id).eq("paths.user_id", user.id).maybeSingle<StepRow>();
  if (stepError) return fail("not_ready");
  if (!step?.chapter_id) return fail("not_found");

  const [chapters, lessons, attempts, progress, interviews] = await Promise.all([
    readPages((from, to) => supabase.from("path_chapters").select("id, title, job_level, test_out, sort_order")
      .eq("path_id", step.path_id).eq("user_id", user.id).order("id").range(from, to)
      .overrideTypes<ChapterRow[], { merge: false }>()),
    readPages((from, to) => supabase.from("path_lessons")
      .select("id, step_id, sort_order, path_steps!inner(position, chapter_id)")
      .eq("path_steps.path_id", step.path_id).eq("user_id", user.id).order("id").range(from, to)
      .overrideTypes<OrderedLessonRow[], { merge: false }>()),
    readPages((from, to) => supabase.from("lesson_attempts").select("lesson_id, correct, total")
      .eq("user_id", user.id).order("id").range(from, to).overrideTypes<AttemptRow[], { merge: false }>()),
    readPages((from, to) => supabase.from("lesson_progress").select("lesson_id, status")
      .eq("user_id", user.id).order("lesson_id").range(from, to).overrideTypes<ProgressRow[], { merge: false }>()),
    readPages((from, to) => supabase.from("chapter_interviews").select("chapter_id")
      .eq("user_id", user.id).eq("passed", true).order("id").range(from, to)
      .overrideTypes<{ chapter_id: string }[], { merge: false }>()),
  ]);
  if (!chapters || !lessons || !attempts || !progress || !interviews) return fail("not_ready");
  const byChapter = new Map(chapters.map((chapter) => [chapter.id, chapter]));
  const chapter = byChapter.get(step.chapter_id);
  if (!chapter) return fail("not_found");
  const rows: PathLessonRow[] = lessons.map(({ id, step_id, sort_order, path_steps: parent }) => ({
    id, stepId: step_id, sortOrder: sort_order, stepPosition: parent.position, chapterId: parent.chapter_id,
    testOut: parent.chapter_id !== null && byChapter.get(parent.chapter_id)?.test_out === true,
  }));
  const activity = lessonActivity(attempts, progress);
  const completedChapters = new Set(interviews.map(({ chapter_id }) => chapter_id));
  const state = lessonStates(rows, activity, { completedChapters }).get(lesson.id);
  if (!state) return fail("not_found");
  if (state.status === "locked") return fail("locked");

  const concepts = LessonContentSchema.shape.concepts.safeParse(lesson.concepts);
  if (!concepts.success) return fail("not_ready");
  const pathTitle = step.paths.dream;
  const storedIsBroken = lesson.lesson_content !== null && lesson.lesson_content !== undefined && parseLessonContent(lesson.lesson_content) === null;
  const result = await loadLessonContent({
    title: lesson.title,
    concepts: concepts.data,
    lang: lesson.lang,
    step,
    chapter: { title: chapter.title, level: chapter.job_level },
    pathTitle,
    sourceIds: lesson.source_ids,
    stored: lesson.lesson_content,
    // UUIDs spread the opportunity for a practical task across about half the lessons.
    includeTask: parseInt(lesson.id.slice(-1), 16) % 2 === 0,
  }, {
    async takeQuota() {
      const quota = await takeAiQuota(supabase, user.id, "lesson_v3", t);
      if (quota.ok) return quota;
      return quota.message === t.ai.quota
        ? { ok: false, reason: "quota", error: quota.message }
        : { ok: false, reason: "not_ready" };
    },
    lookupSources: (ids) => getOpenAlex().lookupSources(ids),
    generate: generateStructured,
    async save(content) {
      // Normally only an empty lesson is written (a parallel open may have saved first). Stored content that no
      // longer parses is replaced too, or that lesson would be stuck on the fallback for good.
      const exercise = content.exercise.map((question) => {
        if (question.kind !== "task" || !("modelAnswer" in question)) return question;
        const { modelAnswer, ...publicQuestion } = question;
        return { ...publicQuestion, sealedModelAnswer: sealModelAnswer(modelAnswer, {
          userId: user.id, lessonId: lesson.id, questionId: question.id,
        }, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "") };
      });
      const update = createAdminClient().from("path_lessons").update({ lesson_content: { ...content, exercise } })
        .eq("id", lesson.id).eq("user_id", user.id);
      const { data, error } = await (storedIsBroken ? update : update.is("lesson_content", null)).select("id");
      if (error) {
        if (!isNotReady(error.code)) console.error("[learn] could not save lesson content");
        return "not_ready";
      }
      return data?.length ? "saved" : "unchanged";
    },
    async readStored() {
      const { data, error } = await supabase.from("path_lessons").select("lesson_content")
        .eq("id", lesson.id).eq("user_id", user.id).maybeSingle<{ lesson_content: unknown }>();
      if (error) return { ok: false, reason: "not_ready" };
      if (!data) return { ok: false, reason: "not_found" };
      return { ok: true, value: data.lesson_content };
    },
  });
  if (!result.ok) return result.reason === "quota" ? result : fail(result.reason);

  const exercise = exerciseForClient(result.content.exercise, clientQuestionKinds()).map((question) => {
    if (question.kind !== "task") return question;
    const { id, concept, kind, prompt, explain, rubric, starter } = question;
    return { id, concept, kind, prompt, explain, rubric, ...(starter !== undefined && { starter }) };
  });

  return {
    ok: true,
    lesson: {
      id: lesson.id,
      title: lesson.title,
      lang: lesson.lang,
      concepts: concepts.data,
      // The shared LessonView still declares only the closed kinds until the player work is merged.
      content: { ...result.content, exercise } as Extract<OpenLessonResult, { ok: true }>["lesson"]["content"],
      stepId: step.id,
      stepTitle: step.title,
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      pathTitle,
      nextLessonId: nextLessonId(rows, lesson.id),
      completed: state.status === "done",
    },
  };
}
