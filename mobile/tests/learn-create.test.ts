import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPath } from '../src/features/learn/api';
import { cleanDream, dreamCharactersNeeded } from '../src/features/learn/create';
import { strings } from '../src/features/learn/strings';
import { callAction } from '../src/lib/bridge';

vi.mock('../src/lib/bridge', () => ({ callAction: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: {} }));

beforeEach(() => vi.mocked(callAction).mockReset());

describe('cleanDream', () => {
  it('trims the dream and collapses runs of whitespace', () => {
    expect(cleanDream('  графичен\t \nдизайнер  ')).toBe('графичен дизайнер');
  });

  it('accepts exactly 3 and exactly 120 characters after cleaning', () => {
    expect(cleanDream('  abc  ')).toBe('abc');
    expect(cleanDream(`  ${'a'.repeat(120)}  `)).toBe('a'.repeat(120));
  });

  it.each(['ab', 'a'.repeat(121), '\t \n', undefined, null, 123, ['abc']])('rejects invalid input %j', (text) => {
    expect(cleanDream(text)).toBeNull();
  });

  it('counts the characters still needed after cleaning', () => {
    expect(dreamCharactersNeeded(' \t ')).toBe(3);
    expect(dreamCharactersNeeded(' ab ')).toBe(1);
    expect(dreamCharactersNeeded(' a   b ')).toBe(0);
  });
});

describe('createPath', () => {
  it('sends the cleaned goal, waits beyond the server limit and keeps the success message', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'ok', message: 'Your path is ready.' });
    expect(await createPath('  graphic\t  designer  ', 'en', 'Unconfirmed'))
      .toEqual({ kind: 'ok', value: 'Your path is ready.' });
    expect(callAction).toHaveBeenCalledExactlyOnceWith('createLearningPath', { dream: 'graphic designer' }, 'en', expect.any(Number));
    expect(vi.mocked(callAction).mock.calls[0][3]).toBeGreaterThan(180_000);
  });

  it('keeps the action error including any reason the bridge delivers', async () => {
    const error = { kind: 'error', message: 'The current path was kept.', reason: 'ai_busy' } as const;
    vi.mocked(callAction).mockResolvedValue(error);
    expect(await createPath('Designer', 'en', 'Unconfirmed')).toEqual(error);
  });

  it('passes unauthorized through', async () => {
    vi.mocked(callAction).mockResolvedValue({ kind: 'unauthorized' });
    expect(await createPath('Designer', 'en', 'Unconfirmed')).toEqual({ kind: 'unauthorized' });
  });

  it.each([{ kind: 'ok' }, { kind: 'ok', message: ' ' }, { kind: 'redirect', path: '/path' }] as const)
    ('uses the fallback for an unusable answer %j', async (answer) => {
      vi.mocked(callAction).mockResolvedValue(answer);
      expect(await createPath('Designer', 'en', 'Unconfirmed')).toEqual({ kind: 'error', message: 'Unconfirmed' });
    });

  it.each(['en', 'bg'] as const)('uses the unconfirmed message for a transport failure in %s', async (language) => {
    const { parseResponse } = await vi.importActual<typeof import('../src/lib/bridge')>('../src/lib/bridge');
    vi.mocked(callAction).mockResolvedValue(await parseResponse(new Response(null, { status: 504 }), language));
    const fallback = strings[language].create.unconfirmed;
    expect(await createPath('Designer', language, fallback)).toEqual({ kind: 'error', message: fallback });
  });

  it('refuses an invalid goal without a bridge request', async () => {
    expect(await createPath('  ab  ', 'en', 'Unconfirmed'))
      .toEqual({ kind: 'error', message: strings.en.create.invalidDream });
    expect(callAction).not.toHaveBeenCalled();
  });
});
