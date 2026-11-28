import { expect, it, vi } from 'vitest';
import { openLesson, finishLesson } from '../src/features/quiz/api';
import { callAction } from '../src/lib/bridge';

vi.mock('../src/lib/bridge', () => ({ callAction: vi.fn() }));

it('shares overlapping starts only for the same account, language and lesson, and permits a fresh retry', async () => {
  const reply = { kind: 'error' as const, message: 'Временна грешка' };
  vi.mocked(callAction).mockResolvedValue(reply);
  const open = (user = 'u', lang: 'bg' | 'en' = 'bg') => openLesson(user, 's', 1, lang, 'error');
  const first = open();
  expect(open()).toBe(first);
  expect(open('second')).not.toBe(first);
  expect(open('u', 'en')).not.toBe(first);
  expect(await first).toEqual(reply);
  expect(open()).not.toBe(first);
  expect(callAction).toHaveBeenCalledTimes(4);
  expect(callAction).toHaveBeenCalledWith('startLesson', { step_id: 's', lesson_no: '1' }, 'bg');
});

it('submits one finish with padded answers and keeps the server score including capped XP', async () => {
  const score = { correct: 1, total: 3, hearts: 0, perfect: false, xp: 0 };
  vi.mocked(callAction).mockClear().mockResolvedValue({ kind: 'ok', data: { ok: true, ...score } });
  expect(await finishLesson('lesson', [1, 2], 3, 'en', 'error')).toEqual({ kind: 'ok', value: score });
  expect(callAction).toHaveBeenCalledExactlyOnceWith('finishLesson', { lesson_id: 'lesson', answers: '[1,2,-1]' }, 'en');
});
