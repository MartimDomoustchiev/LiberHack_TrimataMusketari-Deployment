/**
 * The home page's "Today" card: one thing to do now. Pure: the choice and the week row are tested without a database.
 * Order: a lesson in progress; no path yet (choose a goal); nothing pending (you are up to date).
 */
export type NextLesson = { id: string; title: string; stepTitle: string; chapterTitle: string };
export type TodayState =
  | { kind: "lesson"; lesson: NextLesson; done: number; total: number }
  | { kind: "start" }
  | { kind: "caught-up" };

export function chooseToday(input: { hasPath: boolean; nextLesson: NextLesson | null; done: number; total: number }): TodayState {
  if (!input.hasPath) return { kind: "start" };
  if (input.nextLesson) return { kind: "lesson", lesson: input.nextLesson, done: input.done, total: input.total };
  return { kind: "caught-up" };
}

/** Whole percent of the path that is done, 0 when there is nothing to do. */
export function pathPercent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((done / total) * 100)));
}

const DAY_MS = 86_400_000;

/** The last seven days, oldest first, as the caller's day strings (Sofia calendar days in the app). Today is last. */
export function lastSevenDays(now: Date, dayOf: (date: Date) => string): string[] {
  return Array.from({ length: 7 }, (_, i) => dayOf(new Date(now.getTime() - (6 - i) * DAY_MS)));
}

/** One flag per day: did the person finish a level that day. */
export function weekDots(playedDays: ReadonlySet<string>, days: readonly string[]): boolean[] {
  return days.map((day) => playedDays.has(day));
}
