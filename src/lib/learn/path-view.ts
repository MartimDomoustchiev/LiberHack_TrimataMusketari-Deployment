import type { JobLevel } from "@/lib/contracts";
import { firstAvailableLessonId, lessonStates, orderLessons, type LessonActivity, type LessonState } from "./progress";

export type ChapterRow = {
  id: string;
  sort_order: number;
  job_level: JobLevel;
  title: string;
  goal: string;
  test_out: boolean;
};
export type StepRow = {
  id: string;
  chapter_id: string | null;
  position: number;
  title: string;
  description: string;
  done: boolean;
};
export type LessonRow = { id: string; step_id: string; sort_order: number; title: string };
export type AttemptRow = { lesson_id: string; correct: number; total: number };
export type ProgressRow = { lesson_id: string; status: string };

export type LessonCounts = { done: number; total: number };
export type PathLessonView = LessonState & { id: string; title: string };
export type PathChapterView = {
  id: string;
  title: string;
  level: JobLevel;
  goal: string;
  testOut: boolean;
  skipped: boolean;
  progress: LessonCounts;
  steps: { id: string; title: string; description: string; done: boolean; lessons: PathLessonView[] }[];
};
export type LearningPathView = {
  chapters: PathChapterView[];
  progress: LessonCounts;
  nextLesson: { id: string; title: string; stepTitle: string; chapterTitle: string } | null;
};

export function currentPathChapterId({ chapters, nextLesson }: LearningPathView): string | undefined {
  if (!nextLesson) return chapters.at(-1)?.id;
  return chapters.find((chapter) => chapter.steps.some((step) =>
    step.lessons.some((lesson) => lesson.id === nextLesson.id),
  ))?.id;
}

export function pathChapterState(chapter: PathChapterView, currentId: string | undefined) {
  if (chapter.skipped) return "skipped";
  const { done, total } = chapter.progress;
  if (total > 0 && done === total) return "done";
  return chapter.id === currentId ? "current" : "upcoming";
}

export function isPathStepFinished(step: PathChapterView["steps"][number]): boolean {
  return step.lessons.length ? step.lessons.every(({ status }) => status === "done") : step.done;
}

function lessonActivity(attempts: readonly AttemptRow[], progress: readonly ProgressRow[]): Map<string, LessonActivity> {
  const activity = new Map<string, LessonActivity>();
  for (const { lesson_id, status } of progress) {
    if (status === "read") activity.set(lesson_id, { read: true, attempted: false, perfect: false });
  }
  for (const { lesson_id, correct, total } of attempts) {
    const previous = activity.get(lesson_id);
    activity.set(lesson_id, {
      read: previous?.read ?? false,
      attempted: true,
      perfect: previous?.perfect === true || (total > 0 && correct === total),
    });
  }
  return activity;
}

/** Assemble the chapter-based view. A path without chapters still uses the v2 page. */
export function buildPathView({ chapters, steps, lessons, attempts, progress, passedChapterIds }: {
  chapters: readonly ChapterRow[];
  steps: readonly StepRow[];
  lessons: readonly LessonRow[];
  attempts: readonly AttemptRow[];
  progress: readonly ProgressRow[];
  passedChapterIds: ReadonlySet<string>;
}): LearningPathView | null {
  if (chapters.length === 0) return null;

  const chapterById = new Map(chapters.map((chapter) => [chapter.id, chapter]));
  const stepById = new Map(steps.map((step) => [step.id, step]));
  const ordered = orderLessons(lessons.flatMap((lesson) => {
    const step = stepById.get(lesson.step_id);
    const chapter = step?.chapter_id ? chapterById.get(step.chapter_id) : undefined;
    if (!step || !chapter) return [];
    return [{
      id: lesson.id,
      title: lesson.title,
      sortOrder: lesson.sort_order,
      stepId: step.id,
      stepPosition: step.position,
      stepTitle: step.title,
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      testOut: chapter.test_out,
    }];
  }));
  const states = lessonStates(ordered, lessonActivity(attempts, progress), { completedChapters: passedChapterIds });
  const lessonsByStep = Map.groupBy(ordered, (lesson) => lesson.stepId);
  const stepsByChapter = Map.groupBy(
    [...steps].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)),
    (step) => step.chapter_id,
  );

  const chapterViews = [...chapters]
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
    .map((chapter): PathChapterView => {
      const chapterSteps = (stepsByChapter.get(chapter.id) ?? []).map((step) => ({
        id: step.id,
        title: step.title,
        description: step.description,
        done: step.done,
        lessons: (lessonsByStep.get(step.id) ?? []).map(({ id, title }) => ({ id, title, ...states.get(id)! })),
      }));
      const chapterLessons = chapterSteps.flatMap((step) => step.lessons);
      return {
        id: chapter.id,
        title: chapter.title,
        level: chapter.job_level,
        goal: chapter.goal,
        testOut: chapter.test_out,
        skipped: chapter.test_out && passedChapterIds.has(chapter.id),
        steps: chapterSteps,
        progress: { done: chapterLessons.filter((lesson) => lesson.status === "done").length, total: chapterLessons.length },
      };
    });

  // Keep skipped lessons open for practice without sending Continue back to that chapter.
  const nextId = firstAvailableLessonId(ordered.filter((lesson) => !(lesson.testOut && passedChapterIds.has(lesson.chapterId))), states);
  const next = ordered.find((lesson) => lesson.id === nextId);
  return {
    chapters: chapterViews,
    progress: { done: chapterViews.reduce((sum, chapter) => sum + chapter.progress.done, 0), total: ordered.length },
    nextLesson: next ? { id: next.id, title: next.title, stepTitle: next.stepTitle, chapterTitle: next.chapterTitle } : null,
  };
}
