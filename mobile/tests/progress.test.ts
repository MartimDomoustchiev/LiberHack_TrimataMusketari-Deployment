import { describe, expect, it } from 'vitest';
import { calculateProgress, sofiaDate, type ProgressData } from '../src/lib/progress';
const empty: ProgressData = { steps: [], achievements: [], endorsements: [], applications: [] };
describe('progress', () => {
  it('scores categories and ignores withdrawals and steps in weekly XP', () => {
    const p = calculateProgress({ steps: [{done: true}, {done: false}], achievements: [{achieved_on:'2026-11-25'}], endorsements: [{created_at:'2026-11-25T12:00:00Z'}], applications: [{status:'applied', created_at:'2026-11-25T12:00:00Z'}, {status:'withdrawn', created_at:'2026-11-25T12:00:00Z'}] }, new Date('2026-11-25T12:00:00Z'));
    expect([p.xp, p.level, p.weeklyXp, p.dailyXp, p.streak]).toEqual([190, 2, 90, 90, 1]);
    expect(p.quests.map(q => q.current)).toEqual([1, 1, 60]);
    expect(p.badges.map(b => b.unlocked)).toEqual([true, true, false, true, false, true, true, false]);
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
});
