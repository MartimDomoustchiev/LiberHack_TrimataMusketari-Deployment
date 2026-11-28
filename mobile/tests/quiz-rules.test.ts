import { describe, expect, it } from 'vitest';
import * as website from '../../src/lib/quiz';
import {
  HEART_REFILL_MS, LESSONS_PER_STEP, MAX_HEARTS, XP_PER_CORRECT, currentHearts, msUntilNextHeart, parseQuestions,
} from '../src/features/quiz/rules';

const t0 = new Date('2026-11-28T10:00:00Z');
const later = (ms: number) => new Date(t0.getTime() + ms);

describe('quiz rules (copied from the website)', () => {
  it('refills one heart every 30 minutes, up to 5', () => {
    expect(currentHearts(null, null, t0)).toBe(MAX_HEARTS);
    expect(currentHearts(undefined, undefined, t0)).toBe(MAX_HEARTS);
    expect(currentHearts(0, t0, later(HEART_REFILL_MS - 1))).toBe(0);
    expect(currentHearts(0, t0, later(HEART_REFILL_MS))).toBe(1);
    expect(currentHearts(1, t0, later(2 * HEART_REFILL_MS))).toBe(3);
    expect(currentHearts(4, t0, later(10 * HEART_REFILL_MS))).toBe(5);
    expect(currentHearts(2, t0, later(-60_000))).toBe(2);
  });

  it('counts down to the next heart', () => {
    expect(msUntilNextHeart(5, t0, t0)).toBe(0);
    expect(msUntilNextHeart(2, t0, later(10 * 60 * 1000))).toBe(20 * 60 * 1000);
    expect(msUntilNextHeart(0, t0, later(HEART_REFILL_MS + 1000))).toBe(HEART_REFILL_MS - 1000);
  });

  it('drops malformed stored questions', () => {
    const questions = parseQuestions([
      { kind: 'choice', prompt: 'ok?', options: ['a', 'b'], answer: 1, explain: '' },
      { prompt: 'bad', options: ['a'], answer: 4 },
      { prompt: 'no options', answer: 0 },
      null,
    ]);
    expect(questions).toHaveLength(1);
    expect(parseQuestions('nope')).toEqual([]);
  });

  it('stays in sync with src/lib/quiz.ts', () => {
    expect(XP_PER_CORRECT).toBe(website.XP_PER_CORRECT);
    expect([LESSONS_PER_STEP, MAX_HEARTS, HEART_REFILL_MS])
      .toEqual([website.LESSONS_PER_STEP, website.MAX_HEARTS, website.HEART_REFILL_MS]);
    for (const stored of [null, 0, 1, 3, 5]) {
      for (const offset of [-1000, 0, HEART_REFILL_MS - 1, HEART_REFILL_MS, 7 * HEART_REFILL_MS + 5]) {
        expect(currentHearts(stored, stored === null ? null : t0, later(offset)))
          .toBe(website.currentHearts(stored, stored === null ? null : t0, later(offset)));
        if (stored !== null) {
          expect(msUntilNextHeart(stored, t0, later(offset)))
            .toBe(website.msUntilNextHeart(stored, t0, later(offset)));
        }
      }
    }
    const stored = [
      { kind: 'fill', prompt: 'A ___ grid', options: ['x', 'y', 'z'], answer: 2, explain: 'why' },
      { prompt: 'bad', options: ['a'], answer: 1 },
    ];
    expect(parseQuestions(stored)).toEqual(website.parseQuestions(stored));
  });
});
