import { describe, expect, it } from 'vitest';
import { calculateProgress, sofiaDate, type ProgressData } from '../src/lib/progress';
const empty: ProgressData = { steps: [], achievements: [], endorsements: [], applications: [] };
describe('progress', () => {
  it('scores categories and ignores withdrawals and steps in weekly XP', () => {
    const p = calculateProgress({ steps: [{done: true}, {done: false}], achievements: [{achieved_on:'2026-11-25'}], endorsements: [{created_at:'2026-11-25T12:00:00Z'}], applications: [{status:'applied', created_at:'2026-11-25T12:00:00Z'}, {status:'withdrawn', created_at:'2026-11-25T12:00:00Z'}] }, new Date('2026-11-25T12:00:00Z'));
    expect([p.xp, p.level, p.weeklyXp, p.dailyXp, p.streak]).toEqual([190, 2, 90, 90, 1]);
    // lessons today, perfect lesson today, 60 XP today, achievement today
    expect(p.quests.map(q => q.key)).toEqual(['lessonsToday', 'perfectToday', 'earnToday', 'logToday']);
    expect(p.quests.map(q => q.current)).toEqual([0, 0, 60, 1]);
    expect(p.badges.map(b => b.unlocked))
      .toEqual([true, true, false, true, false, true, true, false, false, false]);
  });
  it('uses rising level thresholds', () => { expect(calculateProgress({ ...empty, steps: Array.from({length: 3}, () => ({done:true})) }).level).toBe(3); });
  it('handles Sofia midnight and daylight saving changes', () => {
    expect(sofiaDate('2026-03-28T22:30:00Z')).toBe('2026-03-29');
    expect(sofiaDate('2026-03-29T21:30:00Z')).toBe('2026-03-30');
    expect(sofiaDate('2026-10-25T21:30:00Z')).toBe('2026-10-25');
    const p = calculateProgress({ ...empty, achievements: [{achieved_on:'2026-03-28'}, {achieved_on:'2026-03-29'}], applications: [{status:'applied', created_at:'2026-03-29T21:30:00Z'}] }, new Date('2026-03-30T12:00:00Z'));
    expect(p.streak).toBe(3); expect(p.activity).toEqual([true, false, false, false, false, false, false]); expect(p.weeklyXp).toBe(20);
  });
  it('allows a streak ending yesterday but not earlier', () => {
    const data = { ...empty, achievements: [{achieved_on:'2026-11-23'}, {achieved_on:'2026-11-24'}], endorsements: [{created_at:'2026-11-25T10:00:00Z'}] };
    expect(calculateProgress(data, new Date('2026-11-25T12:00:00Z')).streak).toBe(2);
    expect(calculateProgress(data, new Date('2026-11-26T12:00:00Z')).streak).toBe(0);
    expect(calculateProgress(empty).badges.every(b => !b.unlocked)).toBe(true);
  });
  it('counts quiz XP, lessons and perfect lessons, and a finished lesson as streak activity', () => {
    const attempt = (lesson_id: string, correct: number, xp: number, created_at: string) =>
      ({ lesson_id, correct, total: 6, xp, created_at });
    const quiz = { attempts: [
      attempt('a', 6, 40, '2026-11-25T09:00:00Z'),
      attempt('a', 6, 20, '2026-11-25T10:00:00Z'),
      attempt('b', 4, 20, '2026-11-24T21:30:00Z'), // 23:30 in Sofia, still the 24th
      attempt('c', 6, 40, '2026-11-20T10:00:00Z'), // last week
    ] };
    const p = calculateProgress({ ...empty, quiz }, new Date('2026-11-25T12:00:00Z'));
    expect([p.xp, p.dailyXp, p.weeklyXp, p.streak]).toEqual([120, 60, 80, 2]);
    expect(p.quests.map(q => q.current)).toEqual([2, 1, 60, 0]);
    expect(p.activity).toEqual([false, true, true, false, false, false, false]);
    const badges = Object.fromEntries(p.badges.map(b => [b.key, b]));
    expect(badges.firstLesson.unlocked).toBe(true);
    // two different perfect lessons; replaying "a" doesn't count twice
    expect(badges.fivePerfect.current).toBe(2);
    expect(badges.fivePerfect.unlocked).toBe(false);
  });
  it('keeps the Sofia week boundary, counts each award once and groups translated lessons for the badge', () => {
    const quiz = {
      lessons: ['bg', 'en'].map(id => ({ id, step_id: 's', lesson_no: 1 })),
      attempts: [
        { lesson_id: 'bg', correct: 6, total: 6, xp: 40, created_at: '2026-03-29T20:59:59Z' },
        { lesson_id: 'en', correct: 6, total: 6, xp: 40, created_at: '2026-03-29T21:00:00Z' },
        { lesson_id: 'bg', correct: 6, total: 6, xp: 20, created_at: '2026-03-29T21:01:00Z' },
      ],
    };
    const p = calculateProgress({ ...empty, quiz }, new Date('2026-03-29T22:00:00Z'));
    expect([p.xp, p.level, p.dailyXp, p.weeklyXp, p.streak]).toEqual([100, 2, 60, 60, 2]);
    expect(p.badges.find(b => b.key === 'fivePerfect')?.current).toBe(1);
  });
  it('counts the fourth through sixth focuses toward quests, XP and distinct perfect lessons', () => {
    const lessons = Array.from({ length: 6 }, (_, i) => ({ id: `l${i}`, step_id: 's', lesson_no: i + 1 }));
    const attempts = lessons.map((l, i) => ({
      lesson_id: l.id, correct: 6, total: 6, xp: 40, created_at: i < 3 ? '2026-11-24T09:00Z' : '2026-11-25T09:00Z',
    }));
    const p = calculateProgress({ ...empty, quiz: { lessons, attempts } }, new Date('2026-11-25T12:00Z'));
    expect([p.dailyXp, p.weeklyXp]).toEqual([120, 240]);
    expect(p.quests.map(q => q.current)).toEqual([2, 1, 60, 0]);
    expect(p.badges.find(b => b.key === 'fivePerfect')).toMatchObject({ current: 6, unlocked: true });
  });

  it('caps lesson quests and ignores a quiz that is not set up', () => {
    const many = { attempts: Array.from({ length: 4 }, (_, i) =>
      ({ lesson_id: `l${i}`, correct: 3, total: 6, xp: 15, created_at: '2026-11-25T09:00:00Z' })) };
    const p = calculateProgress({ ...empty, quiz: many }, new Date('2026-11-25T12:00:00Z'));
    expect(p.quests.map(q => q.current)).toEqual([2, 0, 60, 0]);
    expect(calculateProgress({ ...empty, quiz: null }).xp).toBe(0);
  });
});
