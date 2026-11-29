import { describe, expect, it } from 'vitest';
import { cityName, formatDay, otherSitesStrings, postedLabel, strings } from '../src/features/internships/strings';
import { jobsBg, jobsEn } from '../../src/lib/i18n/career/jobs';

const { bg, en } = strings;

function keys(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, item]) =>
    item && typeof item === 'object' ? keys(item, `${prefix}${key}.`) : [`${prefix}${key}`]);
}

describe('internship strings', () => {
  it('uses the web search labels in both languages', () => {
    for (const [language, web] of [['bg', jobsBg], ['en', jobsEn]] as const) {
      for (const key of ['searchTitle', 'searchLabel', 'searchPlaceholder', 'searchButton'] as const) {
        expect(otherSitesStrings[language][key]).toBe(web[key]);
      }
    }
  });
  it('has the same keys in Bulgarian and English, and no emoji or check glyphs', () => {
    expect(keys(bg).sort()).toEqual(keys(en).sort());
    const text = JSON.stringify([bg, en]);
    expect(text).not.toMatch(/[✓✔\u{1F300}-\u{1FAFF}]/u);
  });

  it('says when a listing was posted with the right plural', () => {
    expect(postedLabel(bg, 0)).toBe('Публикувано днес');
    expect(postedLabel(bg, 1)).toBe('Публикувано вчера');
    expect(postedLabel(bg, 5)).toBe('Публикувано преди 5 дни');
    expect(postedLabel(en, 1)).toBe('Posted yesterday');
    expect(postedLabel(en, 21)).toBe('Posted 21 days ago');
  });

  it('counts internships, roles and steps in both languages', () => {
    expect(bg.mapCount(1)).toBe('1 нов стаж за теб');
    expect(bg.mapCount(4)).toBe('4 нови стажа за теб');
    expect(en.mapCount(1)).toBe('1 new internship for you');
    expect(bg.openRoles(1)).toBe('1 отворена позиция');
    expect(en.openRoles(3)).toBe('3 open roles');
    expect(bg.matchAdded(1)).toBe('Добавена е 1 стъпка към пътя ти');
    expect(bg.matchAdded(3)).toBe('Добавени са 3 стъпки към пътя ти');
    expect(en.matchAdded(1)).toBe('1 step added to your path');
    expect(bg.boardCounts(1, 1)).toBe('1 отворена позиция · 1 нова за последните 2 дни');
    expect(en.boardCounts(12, 0)).toBe('12 open roles · 0 new in the last 2 days');
    expect(bg.coverTooLong(1)).toContain('1 знак над');
  });

  it('uses the website step title for missing skills', () => {
    expect(bg.learnStep('Figma')).toBe('Научи Figma');
    expect(en.learnStep('Figma')).toBe('Learn Figma');
  });

  it('shows suggested cities in English and dates like the website', () => {
    expect(cityName('en', 'Велико Търново')).toBe('Veliko Tarnovo');
    expect(cityName('bg', 'Велико Търново')).toBe('Велико Търново');
    expect(cityName('en', 'Шумен')).toBe('Шумен');
    expect(formatDay('en', '2026-12-01')).toBe('1 Dec 2026');
    expect(formatDay('en', '2026-11-30T23:30:00Z')).toBe('1 Dec 2026');
  });
});
