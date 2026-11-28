import { finalAnswers } from '../quiz/model';
import type { QuestionKind, QuizQuestion } from '../quiz/rules';
import {
  firstAvailableLessonId, lessonStates, orderLessons, type LessonActivity, type LessonState, type PathLessonRow,
} from './progress';

/**
 * The v3 learning path as the phone app shows it. Reads use the user's own session (row-level security: own rows only)
 * and the same tables as the website's /learn and /path pages; this file turns those rows into the chapter view
 * (a copy of buildPathView in src/lib/learn/path-view.ts, kept in sync by tests/mobile-learn-parity.test.ts) and reads
 * what the bridge answers. No React Native or `@/` imports (the website's tests load this file too).
 */

export type JobLevel = 'intern' | 'junior' | 'mid' | 'senior';

export type ChapterRow = {
  id: string; sort_order: number; job_level: JobLevel; title: string; goal: string; test_out: boolean;
};
export type StepRow = {
  id: string; chapter_id: string | null; position: number; title: string; description: string; done: boolean;
};
export type LessonRow = { id: string; step_id: string; sort_order: number; title: string };
export type AttemptRow = { lesson_id: string; correct: number; total: number };
export type LoadedAttemptRow = AttemptRow & { xp: number; created_at: string };
export type ProgressRow = { lesson_id: string; status: string };

/** Everything the home screen needs; `null` in AppData = this user has no v3 path (or v3 isn't set up). */
export type LearnData = {
  path: { id: string; dream: string };
  chapters: ChapterRow[];
  steps: StepRow[];
  lessons: LessonRow[];
  attempts: LoadedAttemptRow[];
  progress: ProgressRow[];
  passedChapterIds: string[];
};

export type LessonCounts = { done: number; total: number };
export type LessonItem = LessonState & { id: string; title: string };
export type StepItem = { id: string; title: string; description: string; done: boolean; lessons: LessonItem[] };
export type ChapterItem = {
  id: string; title: string; level: JobLevel; goal: string; testOut: boolean; skipped: boolean;
  progress: LessonCounts; steps: StepItem[];
};
export type LearnView = {
  chapters: ChapterItem[];
  progress: LessonCounts;
  nextLesson: { id: string; title: string; stepTitle: string; chapterTitle: string } | null;
};

/** Grouping without Map.groupBy (older JavaScript engines on phones do not have it). */
function groupBy<T, K>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

function lessonActivity(attempts: readonly AttemptRow[], progress: readonly ProgressRow[]): Map<string, LessonActivity> {
  const activity = new Map<string, LessonActivity>();
  for (const { lesson_id, status } of progress) {
    if (status === 'read') activity.set(lesson_id, { read: true, attempted: false, perfect: false });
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

/** The chapter view. A path without chapters is a v2 path: the quiz map stays. */
export function buildLearnView(data: Omit<LearnData, 'path' | 'attempts'> & { attempts: AttemptRow[] }): LearnView | null {
  const { chapters, steps, lessons, attempts, progress } = data;
  if (chapters.length === 0) return null;
  const passed = new Set(data.passedChapterIds);

  const chapterById = new Map(chapters.map(chapter => [chapter.id, chapter]));
  const stepById = new Map(steps.map(step => [step.id, step]));
  const ordered = orderLessons(lessons.flatMap(lesson => {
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
  const states = lessonStates(ordered as PathLessonRow[], lessonActivity(attempts, progress), { completedChapters: passed });
  const lessonsByStep = groupBy(ordered, lesson => lesson.stepId);
  const stepsByChapter = groupBy(
    [...steps].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)),
    step => step.chapter_id,
  );

  const chapterItems = [...chapters]
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
    .map((chapter): ChapterItem => {
      const chapterSteps = (stepsByChapter.get(chapter.id) ?? []).map((step): StepItem => ({
        id: step.id,
        title: step.title,
        description: step.description,
        done: step.done,
        lessons: (lessonsByStep.get(step.id) ?? []).map(({ id, title }) => ({ id, title, ...states.get(id)! })),
      }));
      const chapterLessons = chapterSteps.flatMap(step => step.lessons);
      return {
        id: chapter.id,
        title: chapter.title,
        level: chapter.job_level,
        goal: chapter.goal,
        testOut: chapter.test_out,
        skipped: chapter.test_out && passed.has(chapter.id),
        steps: chapterSteps,
        progress: { done: chapterLessons.filter(lesson => lesson.status === 'done').length, total: chapterLessons.length },
      };
    });

  // Skipped lessons stay open for practice without sending Continue back to that chapter.
  const nextId = firstAvailableLessonId(ordered.filter(lesson => !(lesson.testOut && passed.has(lesson.chapterId))), states);
  const next = ordered.find(lesson => lesson.id === nextId);
  return {
    chapters: chapterItems,
    progress: { done: chapterItems.reduce((sum, chapter) => sum + chapter.progress.done, 0), total: ordered.length },
    nextLesson: next ? { id: next.id, title: next.title, stepTitle: next.stepTitle, chapterTitle: next.chapterTitle } : null,
  };
}

// ---------------------------------------------------------------- what the bridge answers

type Data = Record<string, unknown> | undefined;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}
function count(value: unknown, max = Number.POSITIVE_INFINITY): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}
function strings(value: unknown, limit: number): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && !!item.trim()).slice(0, limit) : [];
}
const sameId = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const KINDS: readonly QuestionKind[] = ['choice', 'truefalse', 'fill'];

/** A question with the server's id for the AI tutor and optional explanations in option order. */
export type LessonQuestion = QuizQuestion & { id: string; why?: string[] };

function lessonNotes(value: unknown, min: number, max: number, maxCharacters: number): string[] | undefined {
  if (!Array.isArray(value) || value.length < min || value.length > max) return undefined;
  const notes: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim() || item.length > maxCharacters) return undefined;
    notes.push(item);
  }
  return notes;
}

/**
 * The exercise exactly as the server stored it, or null if any question is unusable. All or nothing: the server scores
 * answers by position, so dropping one question would shift every later answer onto the wrong question.
 * Same rules as the website's lesson schema (src/lib/learn/content.ts).
 */
export function readExercise(value: unknown): LessonQuestion[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 12) return null;
  const questions: LessonQuestion[] = [];
  for (const raw of value) {
    if (!record(raw)) return null;
    const { id, kind, prompt, options, answer, explain, why } = raw;
    // the server guarantees a unique id of 1 to 20 characters; without it the tutor cannot be told which question
    if (typeof id !== 'string' || id.length === 0 || id.length > 20) return null;
    if (typeof kind !== 'string' || !KINDS.includes(kind as QuestionKind) || !text(prompt)) return null;
    if (!Array.isArray(options) || options.length < 2 || options.length > 4 || !options.every(option => !!text(option))) return null;
    if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer >= options.length) return null;
    if (kind === 'truefalse' && options.length !== 2) return null;
    if (kind === 'fill' && !(prompt as string).includes('___')) return null;
    questions.push({
      id, kind: kind as QuestionKind, prompt: prompt as string, options: options as string[], answer,
      explain: typeof explain === 'string' ? explain : '',
      why: lessonNotes(why, options.length, options.length, 300),
    });
  }
  return questions;
}

export type LessonSection = { id: string; heading: string; body: string; speakable: string };
export type LessonSource = { title: string; year: number | null; url: string };
export type OpenedLesson = {
  id: string;
  title: string;
  stepTitle: string;
  chapterTitle: string | null;
  sections: LessonSection[];
  sources: LessonSource[];
  questions: LessonQuestion[];
  recap?: string[];
  nextLessonId: string | null;
  completed: boolean;
};

/** openLesson's `data` → a lesson the player can show, or null when it is unusable or is not the lesson asked for. */
export function readOpenedLesson(data: Data, expectedId?: string): OpenedLesson | null {
  const lesson = record(data?.lesson) ? data.lesson : null;
  const content = lesson && record(lesson.content) ? lesson.content : null;
  if (!lesson || !content) return null;
  const id = text(lesson.id);
  const title = text(lesson.title);
  if (!id || !title || (expectedId !== undefined && !sameId(id, expectedId))) return null;

  const rawSections = Array.isArray(content.sections) ? content.sections : [];
  const sections: LessonSection[] = [];
  for (const raw of rawSections) {
    if (!record(raw)) return null;
    const sectionId = text(raw.id);
    const body = text(raw.body);
    if (!sectionId || !body || typeof raw.heading !== 'string') return null;
    sections.push({ id: sectionId, heading: raw.heading, body, speakable: typeof raw.speakable === 'string' ? raw.speakable : '' });
  }
  const questions = readExercise(content.exercise);
  if (sections.length === 0 || !questions) return null;

  const sources = (Array.isArray(content.sources) ? content.sources : []).flatMap((raw): LessonSource[] => {
    if (!record(raw)) return [];
    const sourceTitle = text(raw.title);
    const url = text(raw.url);
    // the link opens in the browser: only web addresses
    if (!sourceTitle || !url || !/^https?:\/\//i.test(url)) return [];
    return [{ title: sourceTitle, year: count(raw.year) ?? null, url }];
  });
  const next = text(lesson.nextLessonId);
  return {
    id, title, sections, sources, questions,
    recap: lessonNotes(content.recap, 1, 5, 200),
    stepTitle: typeof lesson.stepTitle === 'string' ? lesson.stepTitle : '',
    chapterTitle: text(lesson.chapterTitle),
    nextLessonId: next,
    completed: lesson.completed === true,
  };
}

export type FinishedExercise = { attemptId: string; correct: number; total: number; xp: number; perfect: boolean };

/** finishExercise's `data` → the server's score, or null when it is unusable. */
export function readFinishedExercise(data: Data, expectedTotal?: number): FinishedExercise | null {
  if (data?.ok !== true) return null;
  const attemptId = text(data.attemptId);
  const correct = count(data.correct);
  const total = count(data.total);
  const xp = count(data.xp);
  if (!attemptId || correct === null || total === null || xp === null || total === 0 || correct > total) return null;
  if (expectedTotal !== undefined && total !== expectedTotal) return null;
  return { attemptId, correct, total, xp, perfect: correct === total };
}

export type MentorNote = { summary: string; strengths: string[]; weakConcepts: string[]; nextAction: string };

/** reviewAttempt's `data` → the mentor's note, or null when it is unusable. */
export function readMentorNote(data: Data): MentorNote | null {
  if (data?.ok !== true || !record(data.review)) return null;
  const summary = text(data.review.summary);
  if (!summary) return null;
  return {
    summary,
    strengths: strings(data.review.strengths, 5),
    weakConcepts: strings(data.review.weakConcepts, 5),
    nextAction: text(data.review.nextAction) ?? '',
  };
}

/** What finishExercise receives: one option index per question, -1 for any never answered (a JSON array, up to 1024 characters). */
export function exerciseAnswers(chosen: number[], total: number): string {
  return JSON.stringify(finalAnswers(chosen, total));
}

/** Lesson text comes with blank lines between paragraphs. */
export function paragraphs(body: string): string[] {
  return body.split(/\n\s*\n/).map(part => part.trim()).filter(Boolean);
}
