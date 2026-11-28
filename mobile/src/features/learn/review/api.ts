import { callAction, type BridgeResponse } from '@/lib/bridge';
import type { Language } from '@/lib/i18n';
import type { Outcome } from '../api';
import {
  isReviewId, preparingRetryDelay, readAnswerResult, readFailureReason, readStartResult,
  type AnsweredReview, type QuestionState, type ReviewState,
} from './model';

/**
 * Starting a review can make the server ask the AI to write the questions (it waits up to 45 seconds for it), so the app
 * waits a little longer than that. Calling start again resumes the same review, and the server writes questions only once.
 * An answer is one grading and one write.
 */
export const START_REVIEW_TIMEOUT_MS = 60_000;
export const ANSWER_REVIEW_TIMEOUT_MS = 30_000;

function outcome<T>(
  response: BridgeResponse, read: (data: Record<string, unknown> | undefined) => T | null, fallback: string,
): Outcome<T> {
  if (response.kind === 'unauthorized' || response.kind === 'error') return response;
  const value = response.kind === 'ok' ? read(response.data) : null;
  return value ? { kind: 'ok', value } : { kind: 'error', message: fallback };
}

const unusable = (fallback: string): Promise<Outcome<never>> => Promise.resolve({ kind: 'error', message: fallback });

// Opening the review twice in a row (a double tap, or leaving and coming back while the AI writes) shares one request.
// Finished requests are never kept: only the server knows how far the review has come.
const starting = new Map<string, Promise<Outcome<ReviewState>>>();

/** Starts or resumes the review of an exercise attempt. The attempt id comes from the exercise result. */
export function startReview(userId: string, attemptId: string, language: Language, fallback: string): Promise<Outcome<ReviewState>> {
  // an id the server would refuse anyway is not worth a request
  if (!isReviewId(attemptId)) return unusable(fallback);
  const key = JSON.stringify([userId, attemptId.toLowerCase(), language]);
  const pending = starting.get(key);
  if (pending) return pending;
  const request = callAction('startReviewTest', { attempt_id: attemptId }, language, START_REVIEW_TIMEOUT_MS)
    .then(response => outcome(response, readStartResult, fallback))
    .finally(() => starting.delete(key));
  starting.set(key, request);
  return request;
}

/**
 * Starts the review and, while the server answers "preparing" (another request is still writing the questions), asks again
 * after a pause, for a limited time (see preparingRetryDelay). Gives null when `cancelled()` turns true, because the
 * screen was left: nothing is left to show.
 */
export async function startWhenReady(
  start: () => Promise<Outcome<ReviewState>>, pause: (ms: number) => Promise<void>, cancelled: () => boolean,
): Promise<Outcome<ReviewState> | null> {
  for (let retries = 0; ; retries++) {
    const result = await start();
    if (cancelled()) return null;
    const wait = result.kind === 'error' && readFailureReason(result.reason) === 'preparing' ? preparingRetryDelay(retries) : null;
    if (wait === null) return result;
    await pause(wait);
    if (cancelled()) return null;
  }
}

// An answer is saved once however often it is sent, but a double tap should not even make the second request.
const answering = new Map<string, Promise<Outcome<AnsweredReview>>>();

/**
 * Sends the learner's choice (an index into the question's options) and gives back the server's verdict and what comes
 * next. The server grades it, so the screen never needs the correct answer. A choice that is not one of the options is
 * refused here: the bridge turns a missing number into 0, which the server would grade as the first option.
 */
export function answerReview(
  userId: string, current: QuestionState, chosen: number, language: Language, fallback: string,
): Promise<Outcome<AnsweredReview>> {
  const { reviewTestId, question } = current;
  const optionCount = question.options.length;
  if (!isReviewId(reviewTestId) || !Number.isInteger(chosen) || chosen < 0 || chosen >= optionCount) return unusable(fallback);
  const key = JSON.stringify([userId, reviewTestId.toLowerCase(), question.id, chosen, language]);
  const pending = answering.get(key);
  if (pending) return pending;
  const fields = { review_test_id: reviewTestId, question_id: question.id, chosen: String(chosen) };
  const request = callAction('answerReviewQuestion', fields, language, ANSWER_REVIEW_TIMEOUT_MS)
    .then(response => outcome(response, data => readAnswerResult(data, { reviewTestId, optionCount }), fallback))
    .finally(() => answering.delete(key));
  answering.set(key, request);
  return request;
}
