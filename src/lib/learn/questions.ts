import type { AnyExerciseQuestion, ExerciseQuestion } from "@/lib/contracts";

/**
 * Limits and the typed-answer rule for the question kinds beyond "pick one option" (shapes: src/lib/contracts/learn.ts).
 * Pure and free of server-only imports: the lesson generator, the scorer, the web player and (as a tested copy, see
 * tests/mobile-*-parity) the phone app all use these numbers and `normalizeTyped`.
 */

export const QUESTION_KINDS = ["choice", "truefalse", "fill", "multi", "order", "match", "typed", "task"] as const satisfies readonly AnyExerciseQuestion["kind"][];

export const QUESTION_LIMITS = {
  prompt: 500,
  explain: 600,
  /** Options of a multi-select question. */
  multiOptions: { min: 4, max: 6 },
  /** Items of an order question. */
  orderItems: { min: 3, max: 6 },
  /** Pairs of a match question. */
  matchPairs: { min: 3, max: 5 },
  item: 120,
  /** Accepted spellings of a typed answer, and what a learner may type. */
  typedAccepted: 8,
  typedAnswer: 200,
  /** A real task: criteria, characters of the starter and of the learner's answer. At most one task per lesson. */
  rubric: { min: 2, max: 6 },
  rubricItem: 200,
  taskStarter: 600,
  taskAnswer: 1500,
  modelAnswer: 1500,
  tasksPerLesson: 1,
} as const;

/** Bytes (characters) of the `answers` JSON a finish may carry: up to 12 questions with a 1500-character task answer. The old plain-number format stays valid. */
export const MAX_ANSWERS_JSON = 6000;

/** A task is right (and counts as mastered) from this score on. */
export const TASK_PASS_SCORE = 0.7;

/**
 * Compare typed answers after this: Unicode-normalize, lower-case, turn curly quotes straight, drop surrounding
 * quotes or backticks and trailing sentence punctuation (in any order, until stable), collapse white space. Nothing else (no spelling tolerance,
 * no number parsing): the lesson lists the spellings it accepts.
 */
export function normalizeTyped(text: string): string {
  const straight = text.normalize("NFKC").replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D\u201F]/g, '"');
  let value = straight.replace(/\s+/g, " ").trim().toLowerCase();
  // Peel trailing punctuation and wrapping quotes or backticks until nothing changes: "`git status`;" needs both, in that order.
  for (let previous = ""; previous !== value;) {
    previous = value;
    value = value.replace(/[.;:!?,]+$/u, "").trim();
    const wrapped = /^(["'`])(.*)\1$/.exec(value);
    if (wrapped) value = wrapped[2].trim();
  }
  return value;
}

export function typedMatches(answer: string, accepted: readonly string[]): boolean {
  const given = normalizeTyped(answer);
  return given.length > 0 && accepted.some((option) => normalizeTyped(option) === given);
}

export type QuestionKinds = "all" | "closed";

export function isClosedQuestion(question: { kind: AnyExerciseQuestion["kind"] }): question is ExerciseQuestion {
  return question.kind === "choice" || question.kind === "truefalse" || question.kind === "fill";
}

/** Keep the same question ids and positions in every action that serves or scores an exercise. */
export function exerciseForClient<Q extends { kind: AnyExerciseQuestion["kind"] }>(
  questions: readonly Q[], kinds: QuestionKinds,
): Q[] {
  return kinds === "all" ? [...questions] : questions.filter(isClosedQuestion);
}

/** JSONB and the grading providers need text that can round-trip as UTF-8. */
export function validExerciseText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit && !/[\u0000\uD800-\uDFFF]/u.test(value);
}

export function distinctIndexes(indexes: readonly number[], size: number): boolean {
  return indexes.length <= size && new Set(indexes).size === indexes.length
    && indexes.every((index) => Number.isInteger(index) && index >= 0 && index < size);
}
