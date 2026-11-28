/**
 * Quiz game rules, shared by the server actions (which decide XP and hearts) and mirrored by the app.
 * Pure functions only, so they are unit-tested in tests/quiz.test.ts.
 */

export const LESSONS_PER_STEP = 3;
export const QUESTIONS_PER_LESSON = 6;
export const MAX_HEARTS = 5;
/** One heart comes back every 30 minutes. */
export const HEART_REFILL_MS = 30 * 60 * 1000;
export const XP_PER_CORRECT = 5;
export const PERFECT_BONUS = 10;
/** Quiz XP per day (Sofia time), so the league can't be won by replaying one lesson all night. */
export const DAILY_QUIZ_XP_CAP = 300;

export type QuestionKind = "choice" | "truefalse" | "fill";

/** Stored with the lesson. `answer` is the index of the correct option. */
export type QuizQuestion = {
  kind: QuestionKind;
  prompt: string;
  options: string[];
  answer: number;
  explain: string;
};

/** Hearts right now: the stored count plus one per full refill period since it was stored. */
export function currentHearts(stored: number | null | undefined, updatedAt: string | Date | null | undefined, now = new Date()): number {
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

/**
 * The hearts row to store after a lesson: one heart lost per mistake, without throwing away the time
 * already earned toward the next heart (a lesson, even a perfect one, must not postpone the refill).
 * When hearts were full before the lesson, the refill clock starts now, with the first lost heart.
 */
export function heartsRowAfter(
  stored: number | null | undefined, updatedAt: string | Date | null | undefined, mistakes: number, now = new Date(),
): { hearts: number; updated_at: string } {
  const before = currentHearts(stored, updatedAt, now);
  const hearts = heartsAfter(before, mistakes);
  if (before >= MAX_HEARTS || !updatedAt) return { hearts, updated_at: now.toISOString() };
  const since = Math.max(0, now.getTime() - new Date(updatedAt).getTime());
  return { hearts, updated_at: new Date(now.getTime() - (since % HEART_REFILL_MS)).toISOString() };
}

/**
 * The AI writes a few spare questions; keep `n` of them so every kind it wrote stays in the lesson
 * (one fill-in, up to two true/false, then choice), in the AI's order (it goes from easier to harder).
 */
export function pickLessonQuestions(questions: QuizQuestion[], n = QUESTIONS_PER_LESSON): QuizQuestion[] {
  if (questions.length <= n) return questions;
  const picked = new Set<number>();
  const take = (kind: QuestionKind, max: number) => {
    let left = max;
    for (const [i, q] of questions.entries()) {
      if (picked.size >= n || left <= 0) return;
      if (q.kind === kind && !picked.has(i)) {
        picked.add(i);
        left--;
      }
    }
  };
  take("fill", 1);
  take("truefalse", 2);
  take("choice", n);
  take("fill", n);
  take("truefalse", n);
  return questions.filter((_, i) => picked.has(i));
}

/** How many answers are right; `answers` must have one option index per question. */
export function scoreAnswers(questions: QuizQuestion[], answers: number[]): number {
  return questions.reduce((n, q, i) => n + (answers[i] === q.answer ? 1 : 0), 0);
}

/** XP for one finished lesson: 5 per correct answer, +10 if perfect, half for a replay, within the daily cap. */
export function lessonXp(correct: number, total: number, { replay = false, earnedToday = 0 } = {}): number {
  if (total <= 0) return 0;
  let xp = correct * XP_PER_CORRECT + (correct === total ? PERFECT_BONUS : 0);
  if (replay) xp = Math.floor(xp / 2);
  return Math.max(0, Math.min(xp, DAILY_QUIZ_XP_CAP - earnedToday));
}

/** Hearts after a lesson: one is lost per mistake. */
export function heartsAfter(current: number, mistakes: number): number {
  return Math.max(0, Math.min(MAX_HEARTS, current - Math.max(0, mistakes)));
}

/** The Sofia calendar day (YYYY-MM-DD) of a moment, for the daily cap. */
export function sofiaDay(date: string | Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(date));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const TRUE_WORD = /^(true|вярно|правилно|да|yes)[.!]?$/iu;
const FALSE_WORD = /^(false|невярно|грешно|неправилно|не|no)[.!]?$/iu;

/** Raw question from the AI → a clean question, or null if it can't be used. Shuffles choice options. */
export function cleanQuestion(raw: { kind?: string; prompt?: string; options?: string[]; answer?: number; explain?: string }, random = Math.random): QuizQuestion | null {
  const kind: QuestionKind = raw.kind === "truefalse" || raw.kind === "fill" ? raw.kind : "choice";
  const prompt = (raw.prompt ?? "").trim().slice(0, 220);
  const explain = (raw.explain ?? "").trim().slice(0, 240);
  const options = (raw.options ?? []).map((o) => String(o).trim().slice(0, 100)).filter(Boolean);
  const answer = Number(raw.answer);
  if (prompt.length < 8 || !Number.isInteger(answer) || answer < 0 || answer >= options.length) return null;
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return null;
  if (kind === "truefalse" ? options.length !== 2 : options.length < 3 || options.length > 4) return null;
  if (kind === "fill" && !prompt.includes("___")) return null;
  if (kind === "truefalse") {
    // the server swaps in its own "True, False" words in that order: if the AI wrote them the other way
    // round, flip them here so the answer still points at the same truth
    const falseFirst = FALSE_WORD.test(options[0]) && TRUE_WORD.test(options[1]);
    if (falseFirst) return { kind, prompt, options: [options[1], options[0]], answer: 1 - answer, explain };
    return { kind, prompt, options, answer, explain };
  }
  // the model tends to put the right answer first: shuffle, then find it again
  const correct = options[answer];
  const shuffled = [...options];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return { kind, prompt, options: shuffled, answer: shuffled.indexOf(correct), explain };
}

/** Stored JSON → questions (drops anything malformed). */
export function parseQuestions(value: unknown): QuizQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.filter((q): q is QuizQuestion =>
    !!q && typeof q === "object" && typeof q.prompt === "string" && Array.isArray(q.options) &&
    Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length);
}
