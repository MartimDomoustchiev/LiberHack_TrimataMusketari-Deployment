// Keep calculateProgress in sync with the phone app. The parity test runs both implementations.
export const DAILY_XP_GOAL = 60;

export type GameAttempt = { lesson_id: string; correct: number; total: number; xp: number; created_at: string };
export type QuizLessonKey = { id: string; step_id: string; lesson_no: number };

type QuestKey = "lessonsToday" | "perfectToday" | "earnToday" | "logToday";

export type ProgressData = {
  steps: { done: boolean }[];
  achievements: { achieved_on: string }[];
  endorsements: { created_at: string }[];
  applications: { status: string; created_at: string }[];
  /** Finished quiz lessons; missing or null while the quiz isn't set up. */
  quiz?: { attempts: GameAttempt[]; lessons?: QuizLessonKey[] } | null;
  learn?: { attempts: GameAttempt[] } | null;
};

const sofia = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia", year: "numeric", month: "2-digit", day: "2-digit" });
export function sofiaDate(date: Date | string): string {
  const parts = sofia.formatToParts(new Date(date));
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function shift(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
function isPerfect(attempt: { correct: number; total: number }) {
  return attempt.total > 0 && attempt.correct === attempt.total;
}
export function calculateProgress(data: ProgressData, now: Date = new Date()) {
  const today = sofiaDate(now);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const monday = shift(today, -((weekday + 6) % 7));
  const apps = data.applications.filter(a => a.status !== "withdrawn");
  const quizAttempts = data.quiz?.attempts ?? [];
  const learnAttempts = data.learn?.attempts ?? [];
  const attempts = [...quizAttempts, ...learnAttempts];
  const lessonsToday = attempts.filter(a => sofiaDate(a.created_at) === today);
  const events = [
    ...data.achievements.map(a => ({ day: a.achieved_on, xp: 40, active: true })),
    ...data.endorsements.map(e => ({ day: sofiaDate(e.created_at), xp: 30, active: false })),
    ...apps.map(a => ({ day: sofiaDate(a.created_at), xp: 20, active: true })),
    // a finished lesson counts for the streak; its XP is what the server awarded (as in the weekly league)
    ...attempts.map(a => ({ day: sofiaDate(a.created_at), xp: a.xp, active: true })),
  ];
  const xp = data.steps.filter(s => s.done).length * 100 + events.reduce((sum, e) => sum + e.xp, 0);
  // Level 1 starts at 0 XP; each next level costs 100 more XP than the previous one.
  let level = 1;
  while (xp >= 100 * level * (level + 1) / 2) level++;
  const active = new Set(events.filter(e => e.active).map(e => e.day));
  let cursor = active.has(today) ? today : shift(today, -1);
  let streak = 0;
  while (active.has(cursor)) { streak++; cursor = shift(cursor, -1); }
  const dailyXp = events.filter(e => e.day === today).reduce((sum, e) => sum + e.xp, 0);
  const sunday = shift(monday, 6);
  const weeklyXp = events.filter(e => e.day >= monday && e.day <= sunday).reduce((sum, e) => sum + e.xp, 0);
  const done = data.steps.filter(s => s.done).length;
  // Keep quiz keys and v3 lesson IDs separate so each kind counts its own distinct lessons.
  const lessonKeys = new Map(data.quiz?.lessons?.map(l => [l.id, `${l.step_id}:${l.lesson_no}`]));
  const perfectLessons = new Set([
    ...quizAttempts.filter(isPerfect).map(a => `quiz:${lessonKeys.get(a.lesson_id) ?? a.lesson_id}`),
    ...learnAttempts.filter(isPerfect).map(a => `learn:${a.lesson_id}`),
  ]).size;
  const badges = [
    { key: "firstStep", current: done, target: 1 },
    { key: "halfPath", current: done, target: Math.max(1, Math.ceil(data.steps.length / 2)) },
    { key: "wholePath", current: done, target: Math.max(1, data.steps.length) },
    { key: "firstAchievement", current: data.achievements.length, target: 1 },
    { key: "fiveAchievements", current: data.achievements.length, target: 5 },
    { key: "firstEndorsement", current: data.endorsements.length, target: 1 },
    { key: "firstApplication", current: apps.length, target: 1 },
    { key: "sevenDayStreak", current: streak, target: 7 },
    { key: "firstLesson", current: attempts.length, target: 1 },
    { key: "fivePerfect", current: perfectLessons, target: 5 },
  ].map(b => ({ ...b, unlocked: b.current >= b.target }));
  const quests = [
    { key: "lessonsToday", current: Math.min(lessonsToday.length, 2), target: 2 },
    { key: "perfectToday", current: Number(lessonsToday.some(isPerfect)), target: 1 },
    { key: "earnToday", current: Math.min(dailyXp, DAILY_XP_GOAL), target: DAILY_XP_GOAL },
    { key: "logToday", current: Number(data.achievements.some(a => a.achieved_on === today)), target: 1 },
  ] satisfies { key: QuestKey; current: number; target: number }[];
  const activity = Array.from({ length: 7 }, (_, i) => active.has(shift(monday, i)));
  return { xp, level, streak, dailyXp, weeklyXp, activity, quests, badges };
}

export type GameProgress = ReturnType<typeof calculateProgress>;
