import { expect, it, vi } from 'vitest';
import { loadQuiz } from '../src/features/quiz/data';
import { supabase } from '../src/lib/supabase';

vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn() } }));

function history(error?: { code: string }) {
  const readRange = vi.fn((first: number, last: number) => ({
    returns: () => Promise.resolve({
      data: Array.from({ length: Math.min(1_002 - first, last - first + 1) }, (_, i) => ({
        lesson_id: 'same', xp: i + first,
      })),
      error: first > 0 ? error : null,
    }),
  }));
  vi.mocked(supabase.from).mockImplementation(table => {
    const query = {
      select: () => query, eq: () => query, order: () => query,
      range: table === 'quiz_attempts' ? readRange : () => ({ returns: () => ({ data: [], error: null }) }),
      maybeSingle: () => ({ data: null, error: null }),
    };
    return query as unknown as ReturnType<typeof supabase.from>;
  });
  return readRange;
}

it('loads every page including repeated attempts for the same lesson', async () => {
  const ranges = history();
  const data = await loadQuiz('me');
  expect(ranges.mock.calls).toEqual([[0, 499], [500, 999], [1_000, 1_499]]);
  expect(data?.attempts.map(a => a.xp)).toEqual(Array.from({ length: 1_002 }, (_, i) => i));
});
it('handles a missing schema and rejects other errors instead of publishing partial XP', async () => {
  history({ code: 'PGRST205' });
  expect(await loadQuiz('me')).toBeNull();
  history({ code: '42501' });
  await expect(loadQuiz('me')).rejects.toEqual({ code: '42501' });
});
