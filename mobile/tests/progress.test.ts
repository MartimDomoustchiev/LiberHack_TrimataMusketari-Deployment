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
    expect(calculateProgress({ ...empty, quiz, learn: null }, new Date('2026-11-25T12:00:00Z'))).toEqual(p);
    expect(calculateProgress({ ...empty, quiz, learn: { attempts: [] } }, new Date('2026-11-25T12:00:00Z'))).toEqual(p);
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

describe('v3 exercise progress', () => {
  it('awards XP on the Sofia day and week an exercise finishes, and starts a streak', () => {
    const beforeMidnight = { lesson_id: 'a', correct: 4, total: 4, xp: 40, created_at: '2026-03-29T20:59:59Z' };
    const afterMidnight = { lesson_id: 'b', correct: 3, total: 4, xp: 30, created_at: '2026-03-29T21:00:01Z' };
    const now = new Date('2026-03-30T09:00:00Z');
    const first = calculateProgress({ ...empty, learn: { attempts: [afterMidnight] } }, now);
    expect([first.xp, first.dailyXp, first.weeklyXp, first.streak]).toEqual([30, 30, 30, 1]);
    expect(first.activity).toEqual([true, false, false, false, false, false, false]);
    expect(first.quests.map(q => q.current)).toEqual([1, 0, 30, 0]);
    expect(first.badges.find(b => b.key === 'firstLesson')).toMatchObject({ current: 1, unlocked: true });

    const both = calculateProgress({ ...empty, learn: { attempts: [beforeMidnight, afterMidnight] } }, now);
    expect([both.xp, both.dailyXp, both.weeklyXp, both.streak]).toEqual([70, 30, 30, 2]);
    expect(both.quests.map(q => q.current)).toEqual([1, 0, 30, 0]);
  });

  it('combines quiz and v3 XP for levels and caps the combined lessons quest at two', () => {
    const now = new Date('2026-11-25T12:00:00Z');
    const quiz = { attempts: [
      { lesson_id: 'quiz-today', correct: 3, total: 6, xp: 30, created_at: '2026-11-25T10:00:00Z' },
      { lesson_id: 'quiz-yesterday', correct: 6, total: 6, xp: 40, created_at: '2026-11-24T10:00:00Z' },
    ] };
    const exercise = { lesson_id: 'v3', correct: 4, total: 4, xp: 30, created_at: '2026-11-25T11:00:00Z' };
    const mixed = calculateProgress({ ...empty, quiz, learn: { attempts: [exercise] } }, now);
    expect([mixed.xp, mixed.level, mixed.dailyXp, mixed.weeklyXp]).toEqual([100, 2, 60, 100]);
    expect(mixed.quests.map(q => q.current)).toEqual([2, 1, 60, 0]);
    expect(mixed.badges.find(b => b.key === 'firstLesson')?.current).toBe(3);

    const three = calculateProgress({ ...empty, quiz, learn: { attempts: [exercise, { ...exercise, xp: 0 }] } }, now);
    expect(three.quests.find(q => q.key === 'lessonsToday')?.current).toBe(2);
  });

  it('keeps the streak alive and counts a lesson when a replay earns zero XP', () => {
    const original = { lesson_id: 'v3', correct: 4, total: 4, xp: 30, created_at: '2026-11-22T12:00:00Z' };
    const replay = { ...original, xp: 0, created_at: '2026-11-24T12:00:00Z' };
    const quiz = { attempts: [{ lesson_id: 'quiz', correct: 2, total: 6, xp: 10, created_at: '2026-11-23T12:00:00Z' }] };
    const p = calculateProgress({ ...empty, quiz, learn: { attempts: [original, replay] } }, new Date('2026-11-24T13:00:00Z'));
    expect([p.xp, p.dailyXp, p.weeklyXp, p.streak]).toEqual([40, 0, 10, 3]);
    expect(p.activity).toEqual([true, true, false, false, false, false, false]);
    expect(p.quests.map(q => q.current)).toEqual([1, 1, 0, 0]);
  });

  it('counts each perfect lesson once across replays and quiz translations', () => {
    const now = new Date('2026-11-25T12:00:00Z');
    const created_at = '2026-11-25T09:00:00Z';
    const quiz = {
      lessons: [
        { id: 'bg', step_id: 's', lesson_no: 1 }, { id: 'en', step_id: 's', lesson_no: 1 },
        { id: 'quiz-2', step_id: 's', lesson_no: 2 },
      ],
      attempts: ['bg', 'en', 'quiz-2'].map(lesson_id => ({ lesson_id, correct: 6, total: 6, xp: 40, created_at })),
    };
    const exercise = { lesson_id: 'v3', correct: 4, total: 4, xp: 30, created_at };
    const attempts = [exercise, ...Array.from({ length: 4 }, () => ({ ...exercise, xp: 0 }))];
    const replayed = calculateProgress({ ...empty, learn: { attempts } }, now);
    expect(replayed.badges.find(b => b.key === 'fivePerfect')).toMatchObject({ current: 1, unlocked: false });
    expect(replayed.quests.find(q => q.key === 'lessonsToday')?.current).toBe(2);

    const mixedAttempts = [...attempts, { ...exercise, lesson_id: 'v3-2' }];
    const mixed = calculateProgress({ ...empty, quiz, learn: { attempts: mixedAttempts } }, now);
    expect(mixed.badges.find(b => b.key === 'fivePerfect')).toMatchObject({ current: 4, unlocked: false });

    const five = calculateProgress({ ...empty, quiz, learn: { attempts: [
      ...mixedAttempts, { ...exercise, lesson_id: 'v3-3' }, { ...exercise, lesson_id: 'v3-4', correct: 3 },
    ] } }, now);
    expect(five.badges.find(b => b.key === 'fivePerfect')).toMatchObject({ current: 5, unlocked: true });
  });
});
