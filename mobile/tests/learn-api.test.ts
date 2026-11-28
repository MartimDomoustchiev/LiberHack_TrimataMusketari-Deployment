import { beforeEach, describe, expect, it, vi } from 'vitest';
import { finishExercise, markLessonRead, openLesson, OPEN_LESSON_TIMEOUT_MS, reviewAttempt } from '../src/features/learn/api';
import { callAction } from '../src/lib/bridge';

vi.mock('../src/lib/bridge', () => ({ callAction: vi.fn() }));

const LESSON = '0f8b3c2e-1111-4222-8333-444455556666';
const lessonReply = {
  kind: 'ok' as const,
  data: {
    ok: true,
    lesson: {
      id: LESSON, title: 'Flexbox', stepTitle: 'Layout', chapterTitle: 'CSS', nextLessonId: null, completed: false,
      content: {
        sections: [{ id: 's1', heading: 'Intro', body: 'Text' }],
        sources: [],
        exercise: [{ id: 'q1', kind: 'choice', prompt: 'Which?', options: ['a', 'b', 'c'], answer: 0, explain: '' }],
      },
    },
  },
};

beforeEach(() => vi.mocked(callAction).mockReset());

describe('openLesson', () => {
  it('waits for the AI that writes the lesson: longer than the 30 s default, a little over the website\'s two minutes', async () => {
    vi.mocked(callAction).mockResolvedValue(lessonReply);
    const result = await openLesson('u', LESSON, 'en', 'unreadable');
    expect(result.kind).toBe('ok');
    expect(callAction).toHaveBeenCalledExactlyOnceWith('openLesson', { lesson_id: LESSON }, 'en', OPEN_LESSON_TIMEOUT_MS);
    expect(OPEN_LESSON_TIMEOUT_MS).toBeGreaterThan(120_000);
  });

  it('shares overlapping opens only for the same account, language and lesson, and permits a fresh retry', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Busy', reason: 'ai_busy' });
    const first = openLesson('u', LESSON, 'bg', 'x');
    expect(openLesson('u', LESSON, 'bg', 'x')).toBe(first);
    expect(openLesson('other', LESSON, 'bg', 'x')).not.toBe(first);
    expect(openLesson('u', LESSON, 'en', 'x')).not.toBe(first);
    expect(openLesson('u', 'another-lesson', 'bg', 'x')).not.toBe(first);
    await first;
    expect(openLesson('u', LESSON, 'bg', 'x')).not.toBe(first);
    expect(callAction).toHaveBeenCalledTimes(5);
  });

  it('keeps the server\'s message and reason, so the screen can tell "locked" from "busy"', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Finish the lesson before.', reason: 'locked' });
    expect(await openLesson('u', LESSON, 'en', 'x')).toEqual({ kind: 'error', message: 'Finish the lesson before.', reason: 'locked' });
  });

  it('answers with the fallback text when the lesson is unusable or is a different lesson', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true, lesson: { id: 'someone-else', title: 't' } } });
    expect(await openLesson('u', LESSON, 'en', 'We could not open it')).toEqual({ kind: 'error', message: 'We could not open it' });
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok' });
    expect(await openLesson('u2', LESSON, 'en', 'We could not open it')).toEqual({ kind: 'error', message: 'We could not open it' });
  });

  it('passes a signed-out answer on, so the app signs out', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'unauthorized' });
    expect(await openLesson('u3', LESSON, 'en', 'x')).toEqual({ kind: 'unauthorized' });
  });
});

describe('finishExercise', () => {
  const saved = { correct: 2, total: 3, xp: 14, attemptId: 'att-1', results: [] };

  it('sends one padded answer array and keeps the server score', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true, ...saved } });
    expect(await finishExercise(LESSON, [1, 2], 3, 'en', 'error'))
      .toEqual({ kind: 'ok', value: { attemptId: 'att-1', correct: 2, total: 3, xp: 14, perfect: false } });
    expect(callAction).toHaveBeenCalledExactlyOnceWith('finishExercise', { lesson_id: LESSON, answers: '[1,2,-1]' }, 'en');
  });

  it('reports a score for another number of questions as an error instead of showing it', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true, ...saved, total: 5 } });
    expect(await finishExercise(LESSON, [1, 2, 0], 3, 'en', 'We could not confirm')).toEqual({ kind: 'error', message: 'We could not confirm' });
  });

  it('keeps the server\'s refusal text', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Saving failed.' });
    expect(await finishExercise(LESSON, [0], 1, 'bg', 'x')).toEqual({ kind: 'error', message: 'Saving failed.' });
  });
});

describe('markLessonRead', () => {
  it('sends whole seconds, never negative or beyond what the server keeps, and one replay of zero', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true } });
    expect(await markLessonRead(LESSON, 41.6, 'en')).toBe(true);
    expect(callAction).toHaveBeenLastCalledWith('markLessonRead', { lesson_id: LESSON, time_spent_s: '42', replays: '0' }, 'en');
    await markLessonRead(LESSON, -5, 'en');
    expect(callAction).toHaveBeenLastCalledWith('markLessonRead', { lesson_id: LESSON, time_spent_s: '0', replays: '0' }, 'en');
    await markLessonRead(LESSON, 99_999, 'en');
    expect(callAction).toHaveBeenLastCalledWith('markLessonRead', { lesson_id: LESSON, time_spent_s: '7200', replays: '0' }, 'en');
    await markLessonRead(LESSON, Number.NaN, 'en');
    expect(callAction).toHaveBeenLastCalledWith('markLessonRead', { lesson_id: LESSON, time_spent_s: '0', replays: '0' }, 'en');
  });

  it('only reports a failure', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'x' });
    expect(await markLessonRead(LESSON, 10, 'bg')).toBe(false);
  });
});

describe('reviewAttempt', () => {
  const review = { summary: 'Good.', strengths: ['a'], weakConcepts: [], nextAction: 'Next.' };

  it('gives the mentor\'s note', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true, source: 'ai', review } });
    expect(await reviewAttempt('att-1', 'en')).toEqual(review);
    expect(callAction).toHaveBeenCalledExactlyOnceWith('reviewAttempt', { attempt_id: 'att-1' }, 'en', expect.any(Number));
  });

  it('gives null, never an error, when the mentor is unavailable or answers nonsense', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'error', message: 'Not available' });
    expect(await reviewAttempt('att-1', 'en')).toBeNull();
    vi.mocked(callAction).mockResolvedValue({ kind: 'unauthorized' });
    expect(await reviewAttempt('att-1', 'en')).toBeNull();
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true, review: {} } });
    expect(await reviewAttempt('att-1', 'en')).toBeNull();
  });
});
