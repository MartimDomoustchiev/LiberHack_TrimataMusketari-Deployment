import type { QuestionKind } from '../../quiz/rules';

/**
 * The review test after an exercise, as the phone app reads it from the bridge (startReviewTest, answerReviewQuestion).
 * The shapes mirror ReviewState, ReviewFeedback and ReviewFailure in the website's src/lib/coach/review.ts. The server
 * sends a question without its correct answer, so nothing here can reveal it. Every reader answers null for anything
 * unusable: the screen then shows its fallback text. No React Native or `@/` imports (tests load this file in Node).
 */

export type ReviewConcept = { tag: string; label: string };
export type ReviewSummary = { passed: boolean; mastered: ReviewConcept[]; stillWeak: ReviewConcept[] };

export type ReviewQuestion = {
  id: string; concept: string; kind: QuestionKind; prompt: string; options: string[]; recap: string;
};
export type QuestionState = {
  status: 'question';
  reviewTestId: string;
  question: ReviewQuestion;
  position: number;
  total: number;
  /** The second try at a concept the learner got wrong. It keeps the position of the question it follows. */
  isFollowUp: boolean;
  /** Extra questions that only fill a short test; they are not graded. */
  practice: boolean;
};
export type CompleteState = { status: 'complete'; summary: ReviewSummary };
export type ReviewState = { status: 'clean' } | QuestionState | CompleteState;

export type ReviewFeedback = { correct: boolean; chosen: number; explanation: string };
export type AnsweredReview = { state: QuestionState | CompleteState; feedback: ReviewFeedback };

type Data = Record<string, unknown> | undefined;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}
function integer(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** The same check the server makes on an attempt id and a review id before it looks anything up. */
export function isReviewId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/** The server's own pattern (src/app/actions/review.ts): the question's number, then "first" or "follow-up". */
const QUESTION_ID = /^[1-6]-(first|follow-up)$/;
const KINDS: readonly QuestionKind[] = ['choice', 'truefalse', 'fill'];
/** A test has three to six questions on the website; the answer's `chosen` is one digit. */
const MAX_QUESTIONS = 6;
const MAX_OPTIONS = 4;

function readQuestion(value: unknown): ReviewQuestion | null {
  if (!record(value)) return null;
  const { id, concept, kind, prompt, options, recap } = value;
  if (typeof id !== 'string' || !QUESTION_ID.test(id) || !text(concept) || !text(prompt)) return null;
  if (typeof kind !== 'string' || !KINDS.includes(kind as QuestionKind) || typeof recap !== 'string') return null;
  if (!Array.isArray(options) || options.length < 2 || options.length > MAX_OPTIONS || !options.every(option => !!text(option))) return null;
  if (kind === 'truefalse' && options.length !== 2) return null;
  if (kind === 'fill' && !(prompt as string).includes('___')) return null;
  return { id, concept: concept as string, kind: kind as QuestionKind, prompt: prompt as string, options: options as string[], recap };
}

function readConcepts(value: unknown): ReviewConcept[] | null {
  if (!Array.isArray(value)) return null;
  const concepts: ReviewConcept[] = [];
  for (const raw of value) {
    if (!record(raw)) return null;
    const tag = text(raw.tag);
    const label = text(raw.label);
    if (!tag || !label) return null;
    concepts.push({ tag, label });
  }
  return concepts;
}

function readSummary(value: unknown): ReviewSummary | null {
  if (!record(value) || typeof value.passed !== 'boolean') return null;
  const mastered = readConcepts(value.mastered);
  const stillWeak = readConcepts(value.stillWeak);
  if (!mastered || !stillWeak) return null;
  // the server passes a test exactly when no concept is still weak; a contradiction means the answer is not trustworthy
  if (value.passed !== (stillWeak.length === 0)) return null;
  return { passed: value.passed, mastered, stillWeak };
}

/** A review state exactly as the server sent it, or null when anything in it is unusable (all or nothing). */
export function readReviewState(value: unknown): ReviewState | null {
  if (!record(value)) return null;
  if (value.status === 'clean') return { status: 'clean' };
  if (value.status === 'complete') {
    const summary = readSummary(value.summary);
    return summary ? { status: 'complete', summary } : null;
  }
  if (value.status !== 'question') return null;

  const question = readQuestion(value.question);
  const reviewTestId = text(value.reviewTestId);
  const position = integer(value.position);
  const total = integer(value.total);
  if (!question || !reviewTestId || position === null || total === null) return null;
  if (total < 1 || total > MAX_QUESTIONS || position < 1 || position > total) return null;
  if (typeof value.isFollowUp !== 'boolean' || typeof value.practice !== 'boolean') return null;
  return { status: 'question', reviewTestId, question, position, total, isFollowUp: value.isFollowUp, practice: value.practice };
}

/** startReviewTest's `data` → where the review stands (a new test, a resumed one, a finished one, or "nothing to review"). */
export function readStartResult(data: Data): ReviewState | null {
  return data?.ok === true ? readReviewState(data.state) : null;
}

/**
 * answerReviewQuestion's `data` → the server's verdict on the answer and what comes next. `expected` rejects an answer
 * that does not belong to the question on screen: another review, or a choice that is not one of its options.
 */
export function readAnswerResult(data: Data, expected?: { reviewTestId: string; optionCount: number }): AnsweredReview | null {
  if (data?.ok !== true || !record(data.feedback)) return null;
  const state = readReviewState(data.state);
  const { correct, chosen, explanation } = data.feedback;
  // a clean run is only ever an answer to starting; after an answer there is a next question or a summary
  if (!state || state.status === 'clean' || typeof correct !== 'boolean' || typeof explanation !== 'string') return null;
  const picked = integer(chosen);
  if (picked === null || picked < 0 || picked >= (expected?.optionCount ?? MAX_OPTIONS)) return null;
  if (expected && state.status === 'question' && state.reviewTestId.toLowerCase() !== expected.reviewTestId.toLowerCase()) return null;
  return { state, feedback: { correct, chosen: picked, explanation } };
}

// ---------------------------------------------------------------- when something goes wrong

/** The reasons the website's review actions give (ReviewFailureReason in src/lib/coach/review.ts). */
const REASONS = ['unavailable', 'notFound', 'notReady', 'preparing', 'invalidAnswer', 'retry'] as const;
export type ReviewFailureReason = (typeof REASONS)[number];

/** The bridge's `reason` → a known reason, or null (a network failure or a timeout has none). */
export function readFailureReason(value: unknown): ReviewFailureReason | null {
  return REASONS.find(reason => reason === value) ?? null;
}

/**
 * What the button next to Back does after a failure.
 * again: send the same request once more (an answer that was already saved is answered again from the stored choice).
 * reload: ask for the review again, which continues at the server's first unanswered question.
 * none: trying again cannot help (the review does not exist for this learner, or is switched off).
 */
export type Recovery = 'again' | 'reload' | 'none';
export function recoveryFor(step: 'start' | 'answer', reason: ReviewFailureReason | null): Recovery {
  if (reason === 'unavailable' || reason === 'notFound') return 'none';
  if (step === 'answer' && reason === 'invalidAnswer') return 'reload';
  return 'again';
}

/**
 * While another request is still writing the questions the server answers "preparing". It stops waiting for the AI after
 * 45 seconds and then uses the questions it can build without it, so asking for a little over a minute reaches one or the
 * other. Returns the wait before the next ask, or null when the limit is reached.
 */
export const PREPARING_RETRY_DELAY_MS = 4_000;
export const MAX_PREPARING_RETRIES = 15;
export function preparingRetryDelay(retriesDone: number): number | null {
  return Number.isInteger(retriesDone) && retriesDone >= 0 && retriesDone < MAX_PREPARING_RETRIES ? PREPARING_RETRY_DELAY_MS : null;
}

/** How many of the graded concepts the learner showed they know. */
export function reviewScore(summary: ReviewSummary): { mastered: number; total: number } {
  return { mastered: summary.mastered.length, total: summary.mastered.length + summary.stillWeak.length };
}

/** How far through the test the learner is, from 0 to 1: a follow-up does not move the bar, only finishing a position does. */
export function reviewProgress(state: ReviewState): number {
  if (state.status === 'complete') return 1;
  if (state.status === 'clean') return 0;
  return (state.position - 1) / state.total;
}
