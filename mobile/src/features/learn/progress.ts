/**
 * Lesson order and unlocking for v3 paths, copied from the website (src/lib/learn/progress.ts). The server enforces
 * the locks when a lesson is opened; the app only needs the same rule to draw them. tests/mobile-learn-parity.test.ts
 * runs both versions on the same inputs, so a change on one side without the other turns that test red.
 *
 * Rule: lessons follow the path order (step position, then lesson sort order). A lesson is available when the lesson
 * before it is done. Lessons in a test-out chapter are always available, and a chapter whose interview was passed
 * counts as done for unlocking. No React Native or `@/` imports here (the website's tests load this file too).
 */

export type PathLessonRow = {
  id: string;
  stepId: string;
  /** path_steps.position: path-wide, already in chapter order. */
  stepPosition: number;
  /** path_lessons.sort_order inside the step. */
  sortOrder: number;
  chapterId: string | null;
  testOut: boolean;
};

/** What the learner did with a lesson: finished its exercise (attempted, perfect = all correct) or only read it. */
export type LessonActivity = { attempted: boolean; perfect: boolean; read: boolean };

export type LessonStatus = 'done' | 'available' | 'locked';
export type LessonState = { status: LessonStatus; perfect: boolean; read: boolean };

export function orderLessons<T extends PathLessonRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => a.stepPosition - b.stepPosition || a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export function lessonStates(
  rows: readonly PathLessonRow[],
  activity: ReadonlyMap<string, LessonActivity>,
  opts: { completedChapters?: ReadonlySet<string> } = {},
): Map<string, LessonState> {
  const states = new Map<string, LessonState>();
  let previousDone = true;
  for (const row of orderLessons(rows)) {
    const a = activity.get(row.id);
    const done = a?.attempted === true;
    const status: LessonStatus = done ? 'done' : previousDone || row.testOut ? 'available' : 'locked';
    states.set(row.id, { status, perfect: done && a?.perfect === true, read: a?.read === true });
    const chapterDone = row.chapterId !== null && opts.completedChapters?.has(row.chapterId) === true;
    previousDone = done || chapterDone;
  }
  return states;
}

/** The first lesson that is available and not done yet ("Continue"), or null when everything is done or locked. */
export function firstAvailableLessonId(rows: readonly PathLessonRow[], states: ReadonlyMap<string, LessonState>): string | null {
  return orderLessons(rows).find(row => states.get(row.id)?.status === 'available')?.id ?? null;
}
