import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLessonLanguage, loadPosition, savePosition } from '../src/features/learn/voice/api';
import { callAction } from '../src/lib/bridge';

vi.mock('../src/lib/bridge', () => ({ callAction: vi.fn() }));

const db = vi.hoisted(() => ({
  from: vi.fn(), select: vi.fn(), eq: vi.fn(), abortSignal: vi.fn(), maybeSingle: vi.fn(),
}));
vi.mock('../src/lib/supabase', () => ({ supabase: db }));

const LESSON = '0f8b3c2e-1111-4222-8333-444455556666';
const position = { mode: 'exercise', sectionId: 'q3', charIndex: 9, questionId: 'q3' } as const;

beforeEach(() => {
  vi.resetAllMocks();
  for (const chain of [db.from, db.select, db.eq, db.abortSignal]) chain.mockReturnValue(db);
});

describe('voice position API', () => {
  it('sends the saved position as JSON in its own field', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', data: { ok: true } });
    expect(await savePosition(LESSON, position, 'en')).toEqual({ kind: 'ok', value: true });
    expect(callAction).toHaveBeenCalledExactlyOnceWith('saveVoicePosition', {
      lesson_id: LESSON, position: '{"mode":"exercise","sectionId":"q3","charIndex":9,"questionId":"q3"}',
    }, 'en', expect.any(Number));
  });

  it('loads a valid position or a confirmed empty position using only the lesson id', async () => {
    vi.mocked(callAction).mockResolvedValueOnce({ kind: 'ok', data: { ok: true, position } })
      .mockResolvedValueOnce({ kind: 'ok', data: { ok: true, position: null } });
    expect(await loadPosition(LESSON, 'bg')).toEqual({ kind: 'ok', value: position });
    expect(await loadPosition(LESSON, 'bg')).toEqual({ kind: 'ok', value: null });
    expect(callAction).toHaveBeenLastCalledWith('loadVoicePosition', { lesson_id: LESSON }, 'bg', expect.any(Number));
  });

  it('rejects malformed replies and passes through server errors and authorization outcomes', async () => {
    vi.mocked(callAction).mockResolvedValueOnce({ kind: 'ok', data: { ok: true, position: { ...position, charIndex: -1 } } })
      .mockResolvedValueOnce({ kind: 'error', message: 'Access denied', reason: 'locked' })
      .mockResolvedValueOnce({ kind: 'unauthorized' });
    expect(await loadPosition(LESSON, 'en')).toEqual({ kind: 'error', message: 'Could not load your saved place.' });
    expect(await loadPosition(LESSON, 'en')).toEqual({ kind: 'error', message: 'Access denied', reason: 'locked' });
    expect(await savePosition(LESSON, position, 'en')).toEqual({ kind: 'unauthorized' });
  });

  it('returns a failed save as an outcome without logging or throwing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      vi.mocked(callAction).mockResolvedValueOnce({ kind: 'error', message: 'Offline' })
        .mockResolvedValueOnce({ kind: 'ok', data: { ok: false } });
      expect(await savePosition(LESSON, position, 'en')).toEqual({ kind: 'error', message: 'Offline' });
      expect(await savePosition(LESSON, position, 'en')).toEqual({
        kind: 'error', message: 'Could not save your place in the lesson.',
      });
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});

describe('lesson language', () => {
  it('reads only the stored language for this lesson and falls back to null on failure', async () => {
    db.maybeSingle.mockResolvedValueOnce({ data: { lang: 'bg' }, error: null })
      .mockResolvedValueOnce({ data: { lang: 'en' }, error: { code: '42P01' } });
    expect(await loadLessonLanguage(LESSON)).toBe('bg');
    expect(await loadLessonLanguage(LESSON)).toBeNull();
    expect(db.from).toHaveBeenLastCalledWith('path_lessons');
    expect(db.select).toHaveBeenLastCalledWith('lang');
    expect(db.eq).toHaveBeenLastCalledWith('id', LESSON);
  });
});
