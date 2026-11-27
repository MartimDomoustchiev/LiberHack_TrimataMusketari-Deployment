import { describe, expect, it } from 'vitest';
import {
  achievementDraft, achievementError, achievementFields, byMonth, dayLabel, endorsementByline, isCalendarDay,
  isDreamTooShort, isProofLink, isStepTitleTooShort, linkedByStep, monthLabel, nextStepId, skillChips,
  stepLanguage, stepsToTranslate, withPendingDone, type Achievement, type Endorser,
} from '../src/features/progress/model';
import { strings } from '../src/features/progress/strings';

const achievement: Achievement = {
  id: 'a1',
  user_id: 'u1',
  step_id: 's1',
  title: 'Logo',
  description: 'For the club',
  skills: ['Figma', 'Teamwork'],
  achieved_on: '2026-11-02',
  proof_url: 'https://example.com',
  endorsements: [],
};

describe('achievement form', () => {
  it('starts a new draft on today with the preset step, and an edit from the achievement', () => {
    expect(achievementDraft(undefined, 's9', '2026-11-27')).toEqual({
      title: '', description: '', skills: '', achieved_on: '2026-11-27', proof_url: '', step_id: 's9',
    });
    expect(achievementDraft(achievement)).toEqual({
      title: 'Logo', description: 'For the club', skills: 'Figma, Teamwork', achieved_on: '2026-11-02',
      proof_url: 'https://example.com', step_id: 's1',
    });
  });

  it('validates title, date and proof link like the website', () => {
    const draft = achievementDraft(undefined, '', '2026-11-27');
    expect(achievementError({ ...draft, title: ' a ' }, '2026-11-27')).toBe('titleError');
    expect(achievementError({ ...draft, title: 'Ok' }, '2026-11-27')).toBeNull();
    expect(achievementError({ ...draft, title: 'Ok', achieved_on: '2026-11-28' }, '2026-11-27')).toBe('dateError');
    expect(achievementError({ ...draft, title: 'Ok', achieved_on: '2026-02-30' }, '2026-11-27')).toBe('dateError');
    expect(achievementError({ ...draft, title: 'Ok', achieved_on: '27.11.2026' }, '2026-11-27')).toBe('dateError');
    expect(achievementError({ ...draft, title: 'Ok', proof_url: 'example.com' }, '2026-11-27')).toBe('urlError');
    expect(achievementError({ ...draft, title: 'Ok', proof_url: 'ftp://x.org' }, '2026-11-27')).toBe('urlError');
    expect(achievementError({ ...draft, title: 'Ok', proof_url: 'http://x.org/a' }, '2026-11-27')).toBeNull();
  });

  it('sends step_id only when adding, and the id only when editing', () => {
    const draft = { ...achievementDraft(achievement), title: '  Logo 2 ' };
    expect(achievementFields(draft)).toEqual({
      title: 'Logo 2', description: 'For the club', skills: 'Figma, Teamwork', achieved_on: '2026-11-02',
      proof_url: 'https://example.com', step_id: 's1',
    });
    const edit = achievementFields(draft, 'a1');
    expect(edit.id).toBe('a1');
    expect('step_id' in edit).toBe(false);
  });

  it('previews skills the way csv() stores them', () => {
    expect(skillChips(' Figma, figma ,, Teamwork,')).toEqual(['Figma', 'Teamwork']);
    expect(skillChips(Array.from({ length: 12 }, (_, i) => `s${i}`).join(','))).toHaveLength(10);
    expect(skillChips('x'.repeat(50))[0]).toHaveLength(40);
  });

  it('accepts only http and https proof links and real calendar days', () => {
    expect(isProofLink('https://a.bg')).toBe(true);
    expect(isProofLink('javascript:alert(1)')).toBe(false);
    expect(isCalendarDay('2028-02-29')).toBe(true);
    expect(isCalendarDay('2026-02-29')).toBe(false);
  });
});

describe('log list', () => {
  it('groups by month, newest first', () => {
    const items = [
      { id: '1', achieved_on: '2026-10-05' },
      { id: '2', achieved_on: '2026-11-20' },
      { id: '3', achieved_on: '2026-11-02' },
      { id: '4', achieved_on: '2025-11-30' },
    ];
    expect(byMonth(items).map(([month, list]) => [month, list.map(item => item.id)])).toEqual([
      ['2026-11', ['2', '3']],
      ['2026-10', ['1']],
      ['2025-11', ['4']],
    ]);
  });

  it('formats days and months without shifting the date', () => {
    expect(dayLabel('2026-11-01', 'en')).toBe('1 Nov 2026');
    expect(monthLabel('2026-11', 'en')).toBe('November 2026');
    expect(monthLabel('2026-11', 'bg')).toMatch(/^Ноември 2026/);
    expect(dayLabel('bad', 'en')).toBe('bad');
  });

  it('names endorsers like the website, hiding anonymous ones except employers and yourself', () => {
    const labels = { anonymous: 'Anonymous profile', member: 'Endorsed by an experienced member' };
    const who: Endorser = {
      id: 'e1', role: 'experienced', full_name: 'Ana Petrova', headline: 'Designer', avatar_path: null,
      is_anonymous: false,
    };
    expect(endorsementByline(who, 'me', labels)).toBe('Ana Petrova, Designer');
    expect(endorsementByline({ ...who, headline: '' }, 'me', labels)).toBe('Ana Petrova');
    expect(endorsementByline({ ...who, is_anonymous: true }, 'me', labels)).toBe('Anonymous profile');
    expect(endorsementByline({ ...who, is_anonymous: true }, 'e1', labels)).toBe('Ana Petrova, Designer');
    expect(endorsementByline({ ...who, is_anonymous: true, role: 'employer' }, 'me', labels))
      .toBe('Ana Petrova, Designer');
    expect(endorsementByline(null, 'me', labels)).toBe(labels.member);
  });
});

describe('path', () => {
  const steps = [
    { id: 's1', done: true, title: 'Научи основите', description: '' },
    { id: 's2', done: false, title: 'Build a portfolio', description: 'Three projects' },
    { id: 's3', done: false, title: '123', description: '' },
  ];

  it('finds the next step and applies ticks that are still saving', () => {
    expect(nextStepId(steps)).toBe('s2');
    expect(nextStepId(withPendingDone(steps, { s2: true }))).toBe('s3');
    expect(withPendingDone(steps, { s1: false })[0].done).toBe(false);
    expect(nextStepId([{ id: 'x', done: true }])).toBeNull();
  });

  it('detects step languages with the website rule', () => {
    expect(stepLanguage(steps[0])).toBe('bg');
    expect(stepLanguage(steps[1])).toBe('en');
    expect(stepLanguage(steps[2])).toBeNull();
    expect(stepsToTranslate(steps, 'bg')).toBe(1);
    expect(stepsToTranslate(steps, 'en')).toBe(1);
  });

  it('lists linked achievements per step', () => {
    const map = linkedByStep([
      { id: 'a', step_id: 's1', title: 'A' },
      { id: 'b', step_id: null, title: 'B' },
      { id: 'c', step_id: 's1', title: 'C' },
    ]);
    expect(map.get('s1')?.map(item => item.title)).toEqual(['A', 'C']);
    expect(map.size).toBe(1);
  });

  it('applies the website minimum lengths', () => {
    expect(isDreamTooShort(' ab ')).toBe(true);
    expect(isDreamTooShort('Chef')).toBe(false);
    expect(isStepTitleTooShort('a')).toBe(true);
    expect(isStepTitleTooShort('ok')).toBe(false);
  });
});

describe('strings', () => {
  it('has the same keys in both languages and correct plurals', () => {
    expect(Object.keys(strings.en).sort()).toEqual(Object.keys(strings.bg).sort());
    expect(strings.bg.count(1)).toBe('1 записано постижение');
    expect(strings.bg.count(3)).toBe('3 записани постижения');
    expect(strings.bg.endorsements(1)).toBe('1 препоръка');
    expect(strings.en.endorsements(2)).toBe('2 endorsements');
  });
});
