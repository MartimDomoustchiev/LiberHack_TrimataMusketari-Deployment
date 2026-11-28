/**
 * Quiz game rules the app needs, copied from the website's src/lib/quiz.ts.
 * KEEP IN SYNC with src/lib/quiz.ts: the server decides XP and hearts; the app only mirrors the
 * numbers to show them (hearts in the status pill, which lessons are open). Tested in tests/quiz-rules.test.ts.
 */

export const LESSONS_PER_STEP = 6;
export const XP_PER_CORRECT = 5;
export const MAX_HEARTS = 5;
/** One heart comes back every 30 minutes. */
export const HEART_REFILL_MS = 30 * 60 * 1000;

export type QuestionKind = 'choice' | 'truefalse' | 'fill';

/** Stored with the lesson. `answer` is the index of the correct option. */
export type QuizQuestion = {
  kind: QuestionKind;
  prompt: string;
  options: string[];
  answer: number;
  explain: string;
};

/** Hearts right now: the stored count plus one per full refill period since it was stored. */
export function currentHearts(
  stored: number | null | undefined,
  updatedAt: string | Date | null | undefined,
  now = new Date(),
): number {
  if (stored === null || stored === undefined || !updatedAt) return MAX_HEARTS;
  const since = now.getTime() - new Date(updatedAt).getTime();
  const refilled = since > 0 ? Math.floor(since / HEART_REFILL_MS) : 0;
  return Math.max(0, Math.min(MAX_HEARTS, stored + refilled));
}

/** Milliseconds until the next heart, or 0 when hearts are full. */
export function msUntilNextHeart(stored: number, updatedAt: string | Date, now = new Date()): number {
  if (currentHearts(stored, updatedAt, now) >= MAX_HEARTS) return 0;
  const since = Math.max(0, now.getTime() - new Date(updatedAt).getTime());
  return HEART_REFILL_MS - (since % HEART_REFILL_MS);
}

/** Stored JSON → questions (drops anything malformed). */
export function parseQuestions(value: unknown): QuizQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.filter((q): q is QuizQuestion =>
    !!q && typeof q === 'object' && typeof q.prompt === 'string' && Array.isArray(q.options) &&
    Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length);
}
