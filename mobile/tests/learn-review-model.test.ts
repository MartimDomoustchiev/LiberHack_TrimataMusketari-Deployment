import { describe, expect, it } from 'vitest';
import {
  isReviewId, MAX_PREPARING_RETRIES, PREPARING_RETRY_DELAY_MS, preparingRetryDelay, readAnswerResult, readFailureReason,
  readReviewState, readStartResult, recoveryFor, reviewProgress, reviewScore,
  type ReviewFailureReason, type ReviewSummary,
} from '../src/features/learn/review/model';

const REVIEW_ID = '0f8b3c2e-1111-4222-8333-444455556666';

// the shapes of PublicReviewQuestion, ReviewSummary and ReviewState in src/lib/coach/review.ts
const question = (over: Record<string, unknown> = {}) => ({
  id: '1-first', concept: 'flexbox', kind: 'choice', prompt: 'Which property aligns items?', options: ['a', 'b', 'c'],
  recap: 'Flex items line up on one axis. The other axis crosses it.', ...over,
});
const asking = (over: Record<string, unknown> = {}, q: Record<string, unknown> = {}) => ({
  status: 'question', reviewTestId: REVIEW_ID, question: question(q), position: 1, total: 3, isFollowUp: false, practice: false, ...over,
});
const label = (tag: string) => ({ tag, label: `Label ${tag}` });
const finished = (over: Record<string, unknown> = {}) => ({
  status: 'complete',
  summary: { passed: true, mastered: [label('a'), label('b')], stillWeak: [], ...over },
});
const feedback = (over: Record<string, unknown> = {}) => ({ correct: true, chosen: 1, explanation: 'Because.', ...over });

describe('readReviewState', () => {
  it('reads "nothing to review"', () => {
    expect(readReviewState({ status: 'clean' })).toEqual({ status: 'clean' });
  });

  it('reads a new test: its first question, with the position and the recap', () => {
    expect(readReviewState(asking())).toEqual({
      status: 'question', reviewTestId: REVIEW_ID, position: 1, total: 3, isFollowUp: false, practice: false,
      question: {
        id: '1-first', concept: 'flexbox', kind: 'choice', prompt: 'Which property aligns items?', options: ['a', 'b', 'c'],
        recap: 'Flex items line up on one axis. The other axis crosses it.',
      },
    });
  });

  it('reads a resumed test at the first unanswered question, and a follow-up that keeps its position', () => {
    expect(readReviewState(asking({ position: 3, total: 4 }, { id: '3-first' }))).toMatchObject({ position: 3, total: 4 });
    const followUp = readReviewState(asking({ position: 2, isFollowUp: true }, { id: '2-follow-up' }));
    expect(followUp).toMatchObject({ status: 'question', position: 2, isFollowUp: true, question: { id: '2-follow-up' } });
  });

  it('reads extra practice, true or false and fill-in questions', () => {
    expect(readReviewState(asking({ practice: true, position: 3 }, { id: '3-first' }))).toMatchObject({ practice: true });
    const trueFalse = readReviewState(asking({}, { kind: 'truefalse', options: ['True', 'False'] }));
    expect(trueFalse).toMatchObject({ question: { kind: 'truefalse', options: ['True', 'False'] } });
    const fill = readReviewState(asking({}, { kind: 'fill', prompt: 'Use ___ to center.' }));
    expect(fill).toMatchObject({ question: { kind: 'fill', prompt: 'Use ___ to center.' } });
  });

  it('accepts an empty recap (the screen leaves the box out) but not a missing one', () => {
    expect(readReviewState(asking({}, { recap: '' }))).toMatchObject({ question: { recap: '' } });
    expect(readReviewState(asking({}, { recap: undefined }))).toBeNull();
  });

  it('reads a finished test, passed or not', () => {
    expect(readReviewState(finished())).toEqual({
      status: 'complete', summary: { passed: true, mastered: [label('a'), label('b')], stillWeak: [] },
    });
    expect(readReviewState(finished({ passed: false, mastered: [label('a')], stillWeak: [label('b')] }))).toEqual({
      status: 'complete', summary: { passed: false, mastered: [label('a')], stillWeak: [label('b')] },
    });
  });

  it('refuses a finished test that contradicts itself or has an unusable concept (all or nothing)', () => {
    expect(readReviewState(finished({ passed: true, stillWeak: [label('b')] }))).toBeNull();
    expect(readReviewState(finished({ passed: false, stillWeak: [] }))).toBeNull();
    expect(readReviewState(finished({ passed: 'yes' }))).toBeNull();
    expect(readReviewState(finished({ mastered: [label('a'), { tag: 'b' }] }))).toBeNull();
    expect(readReviewState(finished({ mastered: [label('a'), { tag: '', label: 'x' }] }))).toBeNull();
    expect(readReviewState(finished({ mastered: 'a' }))).toBeNull();
    expect(readReviewState(finished({ stillWeak: undefined }))).toBeNull();
    expect(readReviewState({ status: 'complete' })).toBeNull();
  });

  it('refuses anything that is not a state', () => {
    for (const value of [undefined, null, 'clean', 7, [], {}, { status: 'other' }, { status: 'question' }]) {
      expect(readReviewState(value)).toBeNull();
    }
  });

  it('refuses a question state with any unusable part (all or nothing)', () => {
    const bad: Record<string, unknown>[] = [
      asking({ reviewTestId: '' }),
      asking({ reviewTestId: 5 }),
      asking({ position: 0 }),
      asking({ position: 4, total: 3 }),
      asking({ position: 1.5 }),
      asking({ total: 0 }),
      asking({ total: 7, position: 1 }),
      asking({ total: '3' }),
      asking({ isFollowUp: 'no' }),
      asking({ isFollowUp: undefined }),
      asking({ practice: 0 }),
      { ...asking(), question: null },
      { ...asking(), question: [] },
      asking({}, { id: 'first' }),
      asking({}, { id: '7-first' }),
      asking({}, { id: '0-first' }),
      asking({}, { id: '1-second' }),
      asking({}, { id: '1-first ' }),
      asking({}, { kind: 'essay' }),
      asking({}, { kind: undefined }),
      asking({}, { concept: '' }),
      asking({}, { prompt: '   ' }),
      asking({}, { prompt: 4 }),
      asking({}, { options: ['only one'] }),
      asking({}, { options: ['a', 'b', 'c', 'd', 'e'] }),
      asking({}, { options: ['a', '', 'c'] }),
      asking({}, { options: ['a', 3, 'c'] }),
      asking({}, { options: 'abc' }),
      asking({}, { kind: 'truefalse', options: ['a', 'b', 'c'] }),
      asking({}, { kind: 'fill', prompt: 'No blank here', options: ['a', 'b', 'c'] }),
    ];
    for (const value of bad) expect(readReviewState(value), JSON.stringify(value)).toBeNull();
  });

  it('never shows a correct answer or an explanation, even if the server were to send one', () => {
    const state = readReviewState(asking({}, { answer: 1, explain: 'secret' }));
    expect(state).not.toBeNull();
    expect(JSON.stringify(state)).not.toContain('secret');
    expect(state && 'question' in state && 'answer' in state.question).toBe(false);
  });
});

describe('readStartResult (what startReviewTest answers)', () => {
  it('reads the review state of an ok answer', () => {
    expect(readStartResult({ ok: true, state: { status: 'clean' } })).toEqual({ status: 'clean' });
    expect(readStartResult({ ok: true, state: asking() })).toMatchObject({ status: 'question', position: 1 });
    expect(readStartResult({ ok: true, state: finished() })).toMatchObject({ status: 'complete' });
  });

  it('refuses an answer that is not ok, has no state or has an unusable one', () => {
    expect(readStartResult(undefined)).toBeNull();
    expect(readStartResult({})).toBeNull();
    expect(readStartResult({ ok: false, state: { status: 'clean' } })).toBeNull();
    expect(readStartResult({ ok: true })).toBeNull();
    expect(readStartResult({ ok: true, state: { status: 'question' } })).toBeNull();
  });
});

describe('readAnswerResult (what answerReviewQuestion answers)', () => {
  const expected = { reviewTestId: REVIEW_ID, optionCount: 3 };

  it('reads the verdict and the next question', () => {
    const next = asking({ position: 2 }, { id: '2-first' });
    expect(readAnswerResult({ ok: true, state: next, feedback: feedback() }, expected)).toMatchObject({
      state: { status: 'question', position: 2, question: { id: '2-first' } },
      feedback: { correct: true, chosen: 1, explanation: 'Because.' },
    });
  });

  it('reads a wrong first answer followed by the follow-up at the same position', () => {
    const next = asking({ position: 1, isFollowUp: true }, { id: '1-follow-up' });
    expect(readAnswerResult({ ok: true, state: next, feedback: feedback({ correct: false, chosen: 0 }) }, expected)).toMatchObject({
      state: { isFollowUp: true, position: 1 }, feedback: { correct: false, chosen: 0 },
    });
  });

  it('reads the last answer: the summary comes with the verdict', () => {
    expect(readAnswerResult({ ok: true, state: finished(), feedback: feedback() }, expected)).toMatchObject({
      state: { status: 'complete', summary: { passed: true } },
    });
  });

  it('keeps the choice the server stored, which can differ from the one just sent after a lost answer', () => {
    const result = readAnswerResult({ ok: true, state: finished(), feedback: feedback({ chosen: 2 }) }, expected);
    expect(result?.feedback.chosen).toBe(2);
  });

  it('refuses a choice that is not one of the options', () => {
    for (const chosen of [-1, 3, 4, 1.5, '1', null, undefined]) {
      expect(readAnswerResult({ ok: true, state: finished(), feedback: feedback({ chosen }) }, expected), String(chosen)).toBeNull();
    }
    expect(readAnswerResult({ ok: true, state: finished(), feedback: feedback({ chosen: 3 }) }, { ...expected, optionCount: 4 })).not.toBeNull();
  });

  it('refuses a next question that belongs to another review (ignoring letter case)', () => {
    const other = asking({ reviewTestId: '0f8b3c2e-1111-4222-8333-000000000000' });
    expect(readAnswerResult({ ok: true, state: other, feedback: feedback() }, expected)).toBeNull();
    const upper = asking({ reviewTestId: REVIEW_ID.toUpperCase() });
    expect(readAnswerResult({ ok: true, state: upper, feedback: feedback() }, expected)).not.toBeNull();
  });

  it('refuses "nothing to review" after an answer, a missing verdict and an answer that is not ok', () => {
    expect(readAnswerResult({ ok: true, state: { status: 'clean' }, feedback: feedback() }, expected)).toBeNull();
    expect(readAnswerResult({ ok: true, state: finished() }, expected)).toBeNull();
    expect(readAnswerResult({ ok: true, state: finished(), feedback: feedback({ correct: 'true' }) }, expected)).toBeNull();
    expect(readAnswerResult({ ok: true, state: finished(), feedback: feedback({ explanation: undefined }) }, expected)).toBeNull();
    expect(readAnswerResult({ ok: false, state: finished(), feedback: feedback() }, expected)).toBeNull();
    expect(readAnswerResult({ ok: true, state: { status: 'question' }, feedback: feedback() }, expected)).toBeNull();
    expect(readAnswerResult(undefined, expected)).toBeNull();
  });
});

describe('failures', () => {
  const reasons: ReviewFailureReason[] = ['unavailable', 'notFound', 'notReady', 'preparing', 'invalidAnswer', 'retry'];

  it('knows every reason the website gives, and nothing else', () => {
    for (const reason of reasons) expect(readFailureReason(reason)).toBe(reason);
    for (const other of ['not_found', 'locked', 'ai_busy', '', undefined, null, 4, 'NOTFOUND']) {
      expect(readFailureReason(other)).toBeNull();
    }
  });

  it('offers no retry when the review is missing or switched off', () => {
    for (const step of ['start', 'answer'] as const) {
      expect(recoveryFor(step, 'unavailable')).toBe('none');
      expect(recoveryFor(step, 'notFound')).toBe('none');
    }
  });

  it('retries a start that was not ready, could not load, or timed out (no reason)', () => {
    for (const reason of ['notReady', 'retry', 'preparing', null] as const) expect(recoveryFor('start', reason)).toBe('again');
  });

  it('sends an answer again after a failed save, and reloads the review when the server refuses the answer for this question', () => {
    for (const reason of ['notReady', 'retry', 'preparing', null] as const) expect(recoveryFor('answer', reason)).toBe('again');
    expect(recoveryFor('answer', 'invalidAnswer')).toBe('reload');
  });

  it('waits for a review that is being prepared for longer than the server waits for the AI, then gives up', () => {
    expect(preparingRetryDelay(0)).toBe(PREPARING_RETRY_DELAY_MS);
    expect(preparingRetryDelay(MAX_PREPARING_RETRIES - 1)).toBe(PREPARING_RETRY_DELAY_MS);
    expect(preparingRetryDelay(MAX_PREPARING_RETRIES)).toBeNull();
    expect(preparingRetryDelay(MAX_PREPARING_RETRIES + 50)).toBeNull();
    expect(preparingRetryDelay(-1)).toBeNull();
    expect(preparingRetryDelay(Number.NaN)).toBeNull();
    // the server stops waiting for the AI after 45 s (generationWindow in src/app/actions/review.ts)
    expect(PREPARING_RETRY_DELAY_MS * MAX_PREPARING_RETRIES).toBeGreaterThan(45_000);
    expect(PREPARING_RETRY_DELAY_MS).toBeGreaterThanOrEqual(1_000);
  });
});

describe('what the screen shows', () => {
  const summary = (mastered: number, weak: number): ReviewSummary => ({
    passed: weak === 0,
    mastered: Array.from({ length: mastered }, (_, i) => label(`m${i}`)),
    stillWeak: Array.from({ length: weak }, (_, i) => label(`w${i}`)),
  });

  it('scores the concepts the learner mastered out of all graded ones', () => {
    expect(reviewScore(summary(3, 1))).toEqual({ mastered: 3, total: 4 });
    expect(reviewScore(summary(0, 2))).toEqual({ mastered: 0, total: 2 });
    expect(reviewScore(summary(2, 0))).toEqual({ mastered: 2, total: 2 });
  });

  it('moves the bar when a position is finished, not for a follow-up of the same position', () => {
    const first = readReviewState(asking({ position: 2, total: 4 }, { id: '2-first' }))!;
    const followUp = readReviewState(asking({ position: 2, total: 4, isFollowUp: true }, { id: '2-follow-up' }))!;
    const next = readReviewState(asking({ position: 3, total: 4 }, { id: '3-first' }))!;
    expect(reviewProgress(first)).toBe(0.25);
    expect(reviewProgress(followUp)).toBe(reviewProgress(first));
    expect(reviewProgress(next)).toBe(0.5);
    expect(reviewProgress({ status: 'complete', summary: summary(1, 0) })).toBe(1);
    expect(reviewProgress({ status: 'clean' })).toBe(0);
  });

  it('only accepts ids the server accepts', () => {
    expect(isReviewId(REVIEW_ID)).toBe(true);
    expect(isReviewId(REVIEW_ID.toUpperCase())).toBe(true);
    for (const value of ['', 'abc', `${REVIEW_ID} `, `x${REVIEW_ID}`, undefined, null, 7, `${REVIEW_ID}/../x`]) {
      expect(isReviewId(value), String(value)).toBe(false);
    }
  });
});
