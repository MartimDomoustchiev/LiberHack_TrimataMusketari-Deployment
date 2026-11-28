import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Outcome } from '../src/features/learn/api';
import {
  ANSWER_REVIEW_TIMEOUT_MS, answerReview, START_REVIEW_TIMEOUT_MS, startReview, startWhenReady,
} from '../src/features/learn/review/api';
import {
  MAX_PREPARING_RETRIES, PREPARING_RETRY_DELAY_MS, readReviewState, type QuestionState, type ReviewState,
} from '../src/features/learn/review/model';
import { callAction } from '../src/lib/bridge';

vi.mock('../src/lib/bridge', () => ({ callAction: vi.fn() }));

const ATTEMPT = '11111111-2222-4333-8444-555555555555';
const REVIEW = '0f8b3c2e-1111-4222-8333-444455556666';

const questionOf = (over: Record<string, unknown> = {}) => ({
  id: '1-first', concept: 'flexbox', kind: 'choice', prompt: 'Which?', options: ['a', 'b', 'c'], recap: 'Recap.', ...over,
});
const asking = (over: Record<string, unknown> = {}, q: Record<string, unknown> = {}) => ({
  status: 'question', reviewTestId: REVIEW, question: questionOf(q), position: 1, total: 3, isFollowUp: false, practice: false, ...over,
});
const current = readReviewState(asking()) as QuestionState;
const summary = { passed: true, mastered: [{ tag: 'a', label: 'A' }], stillWeak: [] };
const answered = (over: Record<string, unknown> = {}) => ({
  kind: 'ok' as const,
  data: {
    ok: true, state: asking({ position: 2 }, { id: '2-first' }),
    feedback: { correct: true, chosen: 1, explanation: 'Because.' }, ...over,
  },
});

beforeEach(() => vi.mocked(callAction).mockReset());

describe('startReview', () => {
  it('sends only the attempt id and waits for the AI that writes the questions (60 s)', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true, state: asking() } });
    const result = await startReview('u', ATTEMPT, 'en', 'unreadable');
    expect(result).toMatchObject({ kind: 'ok', value: { status: 'question', reviewTestId: REVIEW, position: 1, total: 3 } });
    expect(callAction).toHaveBeenCalledExactlyOnceWith('startReviewTest', { attempt_id: ATTEMPT }, 'en', START_REVIEW_TIMEOUT_MS);
    // longer than the 45 s the server waits for the AI, shorter than a lesson
    expect(START_REVIEW_TIMEOUT_MS).toBe(60_000);
  });

  it('gives the other states too: nothing to review, and a review that is already finished', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true, state: { status: 'clean' } } });
    expect(await startReview('u1', ATTEMPT, 'bg', 'x')).toEqual({ kind: 'ok', value: { status: 'clean' } });
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true, state: { status: 'complete', summary } } });
    expect(await startReview('u2', ATTEMPT, 'bg', 'x')).toEqual({ kind: 'ok', value: { status: 'complete', summary } });
  });

  it('keeps the server\'s message and reason for every failure, so the screen can choose its buttons', async () => {
    for (const reason of ['unavailable', 'notFound', 'notReady', 'preparing', 'retry']) {
      vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: `Server says ${reason}`, reason });
      expect(await startReview(`u-${reason}`, ATTEMPT, 'en', 'x')).toEqual({ kind: 'error', message: `Server says ${reason}`, reason });
    }
    // a timeout or lost connection has no reason
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: "Couldn't reach OneForAll." });
    expect(await startReview('u-net', ATTEMPT, 'en', 'x')).toEqual({ kind: 'error', message: "Couldn't reach OneForAll." });
  });

  it('answers with the fallback text when the answer is unusable', async () => {
    const unusable = [
      { kind: 'ok' as const },
      { kind: 'ok' as const, data: {} },
      { kind: 'ok' as const, data: { ok: true } },
      { kind: 'ok' as const, data: { ok: true, state: { status: 'question', reviewTestId: REVIEW } } },
      { kind: 'redirect' as const, path: '/somewhere' },
    ];
    for (const [index, reply] of unusable.entries()) {
      vi.mocked(callAction).mockResolvedValue(reply);
      expect(await startReview(`u-bad-${index}`, ATTEMPT, 'en', 'We could not load it'), String(index))
        .toEqual({ kind: 'error', message: 'We could not load it' });
    }
  });

  it('passes a signed-out answer on, so the app signs out', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'unauthorized' });
    expect(await startReview('u-out', ATTEMPT, 'en', 'x')).toEqual({ kind: 'unauthorized' });
  });

  it('does not ask the server about an id it would refuse', async () => {
    expect(await startReview('u', '', 'en', 'nope')).toEqual({ kind: 'error', message: 'nope' });
    expect(await startReview('u', 'not-an-id', 'en', 'nope')).toEqual({ kind: 'error', message: 'nope' });
    expect(callAction).not.toHaveBeenCalled();
  });

  it('shares overlapping starts only for the same account, attempt and language, and permits a fresh retry', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Preparing', reason: 'preparing' });
    const first = startReview('u', ATTEMPT, 'bg', 'x');
    expect(startReview('u', ATTEMPT, 'bg', 'x')).toBe(first);
    expect(startReview('u', ATTEMPT.toUpperCase(), 'bg', 'x')).toBe(first);
    expect(startReview('other', ATTEMPT, 'bg', 'x')).not.toBe(first);
    expect(startReview('u', ATTEMPT, 'en', 'x')).not.toBe(first);
    expect(startReview('u', '99999999-2222-4333-8444-555555555555', 'bg', 'x')).not.toBe(first);
    await first;
    expect(startReview('u', ATTEMPT, 'bg', 'x')).not.toBe(first);
    expect(callAction).toHaveBeenCalledTimes(5);
  });
});

describe('answerReview', () => {
  it('sends the review, the question and the chosen option as strings, with a 30 s limit', async () => {
    vi.mocked(callAction).mockResolvedValue(answered());
    const result = await answerReview('u', current, 1, 'en', 'unreadable');
    expect(callAction).toHaveBeenCalledExactlyOnceWith(
      'answerReviewQuestion', { review_test_id: REVIEW, question_id: '1-first', chosen: '1' }, 'en', ANSWER_REVIEW_TIMEOUT_MS,
    );
    expect(ANSWER_REVIEW_TIMEOUT_MS).toBe(30_000);
    expect(result).toMatchObject({
      kind: 'ok',
      value: { feedback: { correct: true, chosen: 1, explanation: 'Because.' }, state: { status: 'question', position: 2 } },
    });
  });

  it('sends the first option as "0" and a follow-up question by its own id', async () => {
    vi.mocked(callAction).mockResolvedValue(answered({ feedback: { correct: false, chosen: 0, explanation: 'x' } }));
    const followUp = readReviewState(asking({ isFollowUp: true }, { id: '1-follow-up' })) as QuestionState;
    await answerReview('u', followUp, 0, 'bg', 'x');
    expect(callAction).toHaveBeenCalledExactlyOnceWith(
      'answerReviewQuestion', { review_test_id: REVIEW, question_id: '1-follow-up', chosen: '0' }, 'bg', expect.any(Number),
    );
  });

  it('never sends a choice that is not one of the question\'s options (the bridge would turn a missing one into option 0)', async () => {
    for (const chosen of [-1, 3, 4, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(await answerReview('u', current, chosen, 'en', 'nope'), String(chosen)).toEqual({ kind: 'error', message: 'nope' });
    }
    expect(callAction).not.toHaveBeenCalled();
    // four options allow "3"
    vi.mocked(callAction).mockResolvedValue(answered({ feedback: { correct: true, chosen: 3, explanation: '' } }));
    const four = readReviewState(asking({}, { options: ['a', 'b', 'c', 'd'] })) as QuestionState;
    expect((await answerReview('u', four, 3, 'en', 'nope')).kind).toBe('ok');
  });

  it('refuses locally when the review id is not an id', async () => {
    const broken = { ...current, reviewTestId: 'abc' };
    expect(await answerReview('u', broken, 0, 'en', 'nope')).toEqual({ kind: 'error', message: 'nope' });
    expect(callAction).not.toHaveBeenCalled();
  });

  it('keeps the server\'s refusal and its reason', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Choose an option for the current question.', reason: 'invalidAnswer' });
    expect(await answerReview('u-r1', current, 0, 'en', 'x'))
      .toEqual({ kind: 'error', message: 'Choose an option for the current question.', reason: 'invalidAnswer' });
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Could not save.', reason: 'retry' });
    expect(await answerReview('u-r2', current, 0, 'en', 'x')).toEqual({ kind: 'error', message: 'Could not save.', reason: 'retry' });
  });

  it('answers with the fallback text when the verdict is unusable or belongs to another question', async () => {
    const replies = [
      { kind: 'ok' as const },
      { kind: 'ok' as const, data: { ok: true, state: asking() } },
      answered({ feedback: { correct: true, chosen: 7, explanation: '' } }),
      answered({ feedback: { correct: 'yes', chosen: 1, explanation: '' } }),
      answered({ state: asking({ reviewTestId: '99999999-2222-4333-8444-555555555555' }) }),
      answered({ state: { status: 'clean' } }),
    ];
    for (const [index, reply] of replies.entries()) {
      vi.mocked(callAction).mockResolvedValue(reply);
      expect(await answerReview(`u-bad-${index}`, current, 1, 'en', 'We could not check it'), String(index))
        .toEqual({ kind: 'error', message: 'We could not check it' });
    }
  });

  it('passes a signed-out answer on', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'unauthorized' });
    expect(await answerReview('u-out', current, 1, 'en', 'x')).toEqual({ kind: 'unauthorized' });
  });

  it('sends one request for a double tap, and allows the same answer again once the first has finished', async () => {
    let finish: (reply: ReturnType<typeof answered>) => void = () => {};
    vi.mocked(callAction).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const first = answerReview('u', current, 1, 'en', 'x');
    const second = answerReview('u', current, 1, 'en', 'x');
    expect(second).toBe(first);
    expect(callAction).toHaveBeenCalledTimes(1);
    finish(answered());
    expect((await first).kind).toBe('ok');

    vi.mocked(callAction).mockResolvedValue(answered());
    const again = answerReview('u', current, 1, 'en', 'x');
    expect(again).not.toBe(first);
    await again;
    expect(callAction).toHaveBeenCalledTimes(2);
  });

  it('does not merge answers for another option, question, review, account or language', async () => {
    vi.mocked(callAction).mockResolvedValue(answered());
    const base = answerReview('u', current, 1, 'en', 'x');
    const followUp = readReviewState(asking({ isFollowUp: true }, { id: '1-follow-up' })) as QuestionState;
    const otherReview = { ...current, reviewTestId: '99999999-2222-4333-8444-555555555555' };
    const others = [
      answerReview('u', current, 2, 'en', 'x'),
      answerReview('u', followUp, 1, 'en', 'x'),
      answerReview('u', otherReview, 1, 'en', 'x'),
      answerReview('someone', current, 1, 'en', 'x'),
      answerReview('u', current, 1, 'bg', 'x'),
    ];
    for (const other of others) expect(other).not.toBe(base);
    await Promise.all([base, ...others]);
    expect(callAction).toHaveBeenCalledTimes(6);
  });

  it('lets a failed answer be sent again straight away', async () => {
    vi.mocked(callAction).mockResolvedValueOnce({ kind: 'error', message: 'Could not save.', reason: 'retry' });
    expect((await answerReview('u', current, 1, 'en', 'x')).kind).toBe('error');
    vi.mocked(callAction).mockResolvedValueOnce(answered());
    expect((await answerReview('u', current, 1, 'en', 'x')).kind).toBe('ok');
    expect(callAction).toHaveBeenCalledTimes(2);
  });
});

describe('startWhenReady (asking again while the server prepares the review)', () => {
  const ready: Outcome<ReviewState> = { kind: 'ok', value: { status: 'clean' } };
  const preparing: Outcome<ReviewState> = { kind: 'error', message: 'Still preparing.', reason: 'preparing' };
  const never = () => false;

  it('gives the first answer straight away when it is not "preparing"', async () => {
    const pause = vi.fn(async () => {});
    for (const first of [ready, { kind: 'unauthorized' } as const, { kind: 'error', message: 'Gone.', reason: 'notFound' } as const,
      { kind: 'error', message: "Couldn't reach OneForAll." } as const]) {
      const start = vi.fn(async () => first);
      expect(await startWhenReady(start, pause, never)).toBe(first);
      expect(start).toHaveBeenCalledTimes(1);
    }
    expect(pause).not.toHaveBeenCalled();
  });

  it('asks again after a pause while the server says "preparing", and gives the review once it is ready', async () => {
    const start = vi.fn<() => Promise<Outcome<ReviewState>>>()
      .mockResolvedValueOnce(preparing).mockResolvedValueOnce(preparing).mockResolvedValueOnce(ready);
    const pause = vi.fn(async () => {});
    expect(await startWhenReady(start, pause, never)).toBe(ready);
    expect(start).toHaveBeenCalledTimes(3);
    expect(pause.mock.calls).toEqual([[PREPARING_RETRY_DELAY_MS], [PREPARING_RETRY_DELAY_MS]]);
  });

  it('stops after the limit and gives the server\'s "preparing" message for the screen to show', async () => {
    const start = vi.fn(async () => preparing);
    const pause = vi.fn(async () => {});
    expect(await startWhenReady(start, pause, never)).toBe(preparing);
    expect(start).toHaveBeenCalledTimes(MAX_PREPARING_RETRIES + 1);
    expect(pause).toHaveBeenCalledTimes(MAX_PREPARING_RETRIES);
  });

  it('stops without an answer once the screen was left, during a request or during a pause', async () => {
    let left = false;
    const start = vi.fn(async () => {
      left = true;
      return preparing;
    });
    const pause = vi.fn(async () => {});
    expect(await startWhenReady(start, pause, () => left)).toBeNull();
    expect(pause).not.toHaveBeenCalled();

    let leftDuringPause = false;
    const again = vi.fn(async () => preparing);
    const sleepy = vi.fn(async () => { leftDuringPause = true; });
    expect(await startWhenReady(again, sleepy, () => leftDuringPause)).toBeNull();
    expect(again).toHaveBeenCalledTimes(1);
  });
});
