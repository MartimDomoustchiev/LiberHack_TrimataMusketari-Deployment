import { describe, expect, it } from 'vitest';
import { formatDays } from '../src/lib/i18n';

describe('formatDays', () => {
  it('uses singular and plural day forms in both languages', () => {
    expect(formatDays('bg', 1)).toBe('1 ден');
    expect(formatDays('bg', 2)).toBe('2 дни');
    expect(formatDays('en', 1)).toBe('1 day');
    expect(formatDays('en', 2)).toBe('2 days');
  });
  it('uses the correct remaining-time phrase, including zero', () => {
    expect(formatDays('bg', 1, true)).toBe('Остава 1 ден');
    expect(formatDays('bg', 2, true)).toBe('Остават 2 дни');
    expect(formatDays('bg', 0, true)).toBe('Остават 0 дни');
    expect(formatDays('en', 1, true)).toBe('1 day left');
    expect(formatDays('en', 2, true)).toBe('2 days left');
  });
});
