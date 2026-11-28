import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANSWER_TIMEOUT_MS, FINISH_TIMEOUT_MS, finishInterview, sendAnswer, START_TIMEOUT_MS, startInterview,
} from '../src/features/learn/interview/api';
import { callAction } from '../src/lib/bridge';

vi.mock('../src/lib/bridge', () => ({ callAction: vi.fn() }));

const CHAPTER = '0f8b3c2e-1111-4222-8333-444455556666';
const SESSION = '1a2b3c4d-1111-4222-8333-444455556666';
const FALLBACK = "We couldn't open the interview.";

const session = (id = SESSION) => ({
  ok: true,
  session: {
    id, questionCount: 3,
    transcript: [
      { role: 'interviewer', content: 'First?' }, { role: 'candidate', content: 'One.' }, { role: 'interviewer', content: 'Second?' },
    ],
  },
});
const saved = {
  ok: true,
  saved: {
    result: { verdict: 'passed', scores: [{ skill: 'react', score: 80 }], improvements: [] },
    retryAt: null, retryHours: 0,
  },
};

beforeEach(() => vi.mocked(callAction).mockReset());

describe('the timeouts', () => {
  it('waits 60 s for a question, 60 s for an answer and 90 s for the score, longer than the 30 s default', () => {
    expect(START_TIMEOUT_MS).toBe(60_000);
    expect(ANSWER_TIMEOUT_MS).toBe(60_000);
    expect(FINISH_TIMEOUT_MS).toBe(90_000);
  });
});

describe('startInterview', () => {
  it('sends the chapter id with the language and the 60 s timeout, and gives the open chat', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: session() });
    const result = await startInterview('u', CHAPTER, 'en', FALLBACK);
    expect(result).toMatchObject({ kind: 'ok', value: { kind: 'session', session: { id: SESSION, questionCount: 3 } } });
    expect(callAction).toHaveBeenCalledExactlyOnceWith('startInterview', { chapter_id: CHAPTER }, 'en', 60_000);
  });

  it('opens straight on the result when the chapter was passed or is in its cooldown', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: saved });
    expect(await startInterview('u', CHAPTER, 'bg', FALLBACK)).toMatchObject({
      kind: 'ok', value: { kind: 'saved', saved: { passed: true, scores: [{ skill: 'react', score: 80 }] } },
    });
  });

  it('keeps the server\'s message (locked, cooldown, no lessons, AI busy, limit) and its reason', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Finish 2 more steps.' });
    expect(await startInterview('u', CHAPTER, 'en', FALLBACK)).toEqual({ kind: 'error', message: 'Finish 2 more steps.' });
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Busy', reason: 'ai_busy' });
    expect(await startInterview('u', CHAPTER, 'en', FALLBACK)).toEqual({ kind: 'error', message: 'Busy', reason: 'ai_busy' });
  });

  it('passes a signed-out answer on, so the app signs out', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'unauthorized' });
    expect(await startInterview('u', CHAPTER, 'en', FALLBACK)).toEqual({ kind: 'unauthorized' });
  });

  it('answers with the fallback text for anything it cannot use', async () => {
    const unusable = [
      { kind: 'ok' as const },
      { kind: 'ok' as const, data: { ok: true } },
      { kind: 'ok' as const, data: { ok: true, session: { id: SESSION, transcript: [], questionCount: 1 } } },
      { kind: 'ok' as const, data: { ok: true, saved: { result: { verdict: 'maybe', scores: [], improvements: [] }, retryHours: 0 } } },
      { kind: 'redirect' as const, path: '/path' },
    ];
    for (const response of unusable) {
      vi.mocked(callAction).mockResolvedValue(response);
      expect(await startInterview('u', CHAPTER, 'en', FALLBACK), JSON.stringify(response)).toEqual({ kind: 'error', message: FALLBACK });
    }
  });

  it('shares overlapping starts for the same account, chapter and language only, and permits a fresh start afterwards', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: session() });
    const first = startInterview('u', CHAPTER, 'bg', FALLBACK);
    expect(startInterview('u', CHAPTER, 'bg', FALLBACK)).toBe(first);
    expect(startInterview('other', CHAPTER, 'bg', FALLBACK)).not.toBe(first);
    expect(startInterview('u', CHAPTER, 'en', FALLBACK)).not.toBe(first);
    expect(startInterview('u', 'another-chapter', 'bg', FALLBACK)).not.toBe(first);
    await first;
    expect(startInterview('u', CHAPTER, 'bg', FALLBACK)).not.toBe(first);
    expect(callAction).toHaveBeenCalledTimes(5);
  });

  it('asks the server once for two overlapping starts', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: session() });
    const [a, b] = await Promise.all([startInterview('solo', CHAPTER, 'en', FALLBACK), startInterview('solo', CHAPTER, 'en', FALLBACK)]);
    expect(a).toEqual(b);
    expect(callAction).toHaveBeenCalledTimes(1);
  });
});

describe('sendAnswer', () => {
  it('sends the answer exactly as typed, with the question number as text, and the 60 s timeout', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: session() });
    const typed = '  I used a map,\nthen a filter.  \n';
    const result = await sendAnswer(SESSION, typed, 3, 'en', FALLBACK);
    expect(result).toMatchObject({ kind: 'ok', value: { kind: 'session', session: { id: SESSION } } });
    expect(callAction).toHaveBeenCalledExactlyOnceWith(
      'answerInterview', { session_id: SESSION, answer: typed, question_number: '3' }, 'en', 60_000,
    );
  });

  it('does not trim or cut an answer, however long: the server refuses one that is too long and says so', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Enter an answer of 1 to 1500 characters.' });
    const tooLong = ' ' + 'a'.repeat(1500);
    expect(await sendAnswer(SESSION, tooLong, 12, 'en', FALLBACK)).toEqual({ kind: 'error', message: 'Enter an answer of 1 to 1500 characters.' });
    expect(callAction).toHaveBeenCalledWith('answerInterview', { session_id: SESSION, answer: tooLong, question_number: '12' }, 'en', 60_000);
  });

  it('gives the result when the interview had ended meanwhile', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: saved });
    expect(await sendAnswer(SESSION, 'x', 3, 'en', FALLBACK)).toMatchObject({ kind: 'ok', value: { kind: 'saved' } });
  });

  it('refuses a chat of another session, so a stale answer is never shown', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: session('99999999-1111-4222-8333-444455556666') });
    expect(await sendAnswer(SESSION, 'x', 3, 'en', FALLBACK)).toEqual({ kind: 'error', message: FALLBACK });
  });

  it('keeps the server\'s refusal text, passes a signed-out answer on and uses the fallback for nonsense', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'The interview has moved on.' });
    expect(await sendAnswer(SESSION, 'x', 3, 'en', FALLBACK)).toEqual({ kind: 'error', message: 'The interview has moved on.' });
    vi.mocked(callAction).mockResolvedValue({ kind: 'unauthorized' });
    expect(await sendAnswer(SESSION, 'x', 3, 'en', FALLBACK)).toEqual({ kind: 'unauthorized' });
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true } });
    expect(await sendAnswer(SESSION, 'x', 3, 'en', FALLBACK)).toEqual({ kind: 'error', message: FALLBACK });
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok' });
    expect(await sendAnswer(SESSION, 'x', 3, 'en', FALLBACK)).toEqual({ kind: 'error', message: FALLBACK });
  });
});

describe('finishInterview', () => {
  it('sends only the session id, with the 90 s timeout, and gives the saved result', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: saved });
    const result = await finishInterview(SESSION, 'bg', FALLBACK);
    expect(result).toMatchObject({ kind: 'ok', value: { passed: true, retryHours: 0, scores: [{ skill: 'react', score: 80 }] } });
    expect(callAction).toHaveBeenCalledExactlyOnceWith('finishInterview', { session_id: SESSION }, 'bg', 90_000);
  });

  it('does not take an open chat for a result', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: session() });
    expect(await finishInterview(SESSION, 'en', FALLBACK)).toEqual({ kind: 'error', message: FALLBACK });
  });

  it('keeps the server\'s message, passes a signed-out answer on and uses the fallback for nonsense', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Answer the remaining questions first.' });
    expect(await finishInterview(SESSION, 'en', FALLBACK)).toEqual({ kind: 'error', message: 'Answer the remaining questions first.' });
    vi.mocked(callAction).mockResolvedValue({ kind: 'unauthorized' });
    expect(await finishInterview(SESSION, 'en', FALLBACK)).toEqual({ kind: 'unauthorized' });
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true, saved: { result: { verdict: 'passed', scores: [{ skill: 'x', score: 120 }], improvements: [] }, retryHours: 0 } } });
    expect(await finishInterview(SESSION, 'en', FALLBACK)).toEqual({ kind: 'error', message: FALLBACK });
    vi.mocked(callAction).mockResolvedValue({ kind: 'redirect', path: '/interview' });
    expect(await finishInterview(SESSION, 'en', FALLBACK)).toEqual({ kind: 'error', message: FALLBACK });
  });
});
