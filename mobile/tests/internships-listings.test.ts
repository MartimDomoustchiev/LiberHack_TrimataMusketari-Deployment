import { describe, expect, it, vi } from 'vitest';
import {
  applyBoardFilters, APPLICATION_STATUSES, canWithdraw, clearedFilters, companyInitials, daysAgo, dreamCategory,
  formatPay, hasFilters, initialFilters, isFresh, isLive, isSentRedirect, isUuid, letterLength, logoTone,
  mapMatchCount, matchTone, mergePage, searchWords, skillMatch, skillsAlreadyOnPath, websiteHost,
  type Filters, type ListingCard,
} from '../src/features/internships/listings';

function query(filters: Partial<Filters>) {
  const builder = { eq: vi.fn().mockReturnThis(), or: vi.fn().mockReturnThis(), ilike: vi.fn().mockReturnThis() };
  return applyBoardFilters(builder, { ...initialFilters, ...filters }, '2026-11-27');
}

describe('board filters', () => {
  it('queries open internships through their closing day in Sofia', () => {
    const q = query({});
    expect(q.eq.mock.calls).toEqual([['status', 'open'], ['kind', 'internship']]);
    expect(q.or.mock.calls).toEqual([['closes_at.is.null,closes_at.gte.2026-11-27']]);
    expect(q.ilike).not.toHaveBeenCalled();
  });

  it('combines job type, field, partial city, workplace, pay, season and schedule', () => {
    const q = query({
      kind: 'job', category: 'data', city: ' Со%фия ', workplace: 'hybrid', paid: true, summer: true, part: true,
    });
    expect(q.eq.mock.calls).toEqual([
      ['status', 'open'], ['kind', 'job'], ['category', 'data'], ['workplace', 'hybrid'],
      ['paid', true], ['is_summer', true], ['schedule', 'part_time'],
    ]);
    expect(q.ilike.mock.calls).toEqual([['city', '%Со фия%']]);
    expect(query({ full: true }).eq).toHaveBeenCalledWith('schedule', 'full_time');
    expect(query({ part: true, full: true }).eq).not.toHaveBeenCalledWith('schedule', expect.anything());
  });

  it('filters remote work exactly like the website chip', () => {
    expect(query({ workplace: 'remote' }).eq).toHaveBeenCalledWith('workplace', 'remote');
  });

  it('matches bilingual aliases and sanitizes multi-word searches', () => {
    expect(query({ q: 'UX' }).eq).toHaveBeenCalledWith('category', 'design');
    expect(query({ q: 'дизайн' }).or).toHaveBeenCalledWith('search_text.ilike.*дизайн*,category.eq.design');
    expect(query({ q: 'barista' }).or).toHaveBeenCalledWith('search_text.ilike.*barista*');
    expect(query({ q: 'web,(*%intern_)' }).ilike.mock.calls)
      .toEqual([['search_text', '%web%'], ['search_text', '%intern%']]);
    expect(searchWords('an')).toEqual({ words: [], category: null });
    expect(searchWords('constructor').category).toBeNull();
  });

  it('knows when filters are set and clears them but keeps the internships / jobs switch', () => {
    expect(hasFilters(initialFilters)).toBe(false);
    expect(hasFilters({ ...initialFilters, summer: true })).toBe(true);
    expect(hasFilters({ ...initialFilters, kind: 'job' })).toBe(false);
    expect(clearedFilters({ ...initialFilters, kind: 'job', city: 'Варна', paid: true }))
      .toEqual({ ...initialFilters, kind: 'job' });
  });

  it('appends later pages without repeating listings that moved', () => {
    expect(mergePage([{ id: 'a' }, { id: 'b' }], [{ id: 'b' }, { id: 'c' }]))
      .toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  });
});

describe('match', () => {
  it('deduplicates skills and matches case-insensitively', () => {
    expect(skillMatch([' SQL', 'sql', 'Excel ', ''], ['Sql '])).toEqual({ pct: 50, have: ['SQL'], missing: ['Excel'] });
    expect(skillMatch([], ['SQL']).pct).toBe(0);
  });

  it('uses the website match tones', () => {
    expect([90, 70, 69, 40, 39, 0].map(matchTone)).toEqual(['good', 'good', 'fair', 'fair', 'low', 'low']);
  });

  it('knows when the missing skills are already steps on the path', () => {
    const learn = (skill: string) => `Научи ${skill}`;
    expect(skillsAlreadyOnPath(['Figma', 'SQL'], ['научи figma', 'Научи SQL'], learn)).toBe(true);
    expect(skillsAlreadyOnPath(['Figma', 'SQL'], ['Научи Figma'], learn)).toBe(false);
    expect(skillsAlreadyOnPath([], ['Научи Figma'], learn)).toBe(false);
  });

  it('finds the field of a dream job', () => {
    expect(dreamCategory('Графичен дизайнер')).toBe('design');
    expect(dreamCategory('Software engineer')).toBe('engineering');
    expect(dreamCategory('Учител')).toBeNull();
  });

  it('counts internships for the Map by skill or dream field, without ones already applied to', () => {
    const base: Pick<ListingCard, 'id' | 'kind' | 'category' | 'skills'> = {
      id: 'a', kind: 'internship', category: 'data', skills: ['SQL'],
    };
    const roles = [
      base,
      { ...base, id: 'b', skills: [], category: 'design' as const },
      { ...base, id: 'c', skills: [] },
      { ...base, id: 'd', kind: 'job' as const },
      { ...base, id: 'e' },
    ];
    expect(mapMatchCount(roles, ['e'], ['sql'], 'UX дизайнер')).toBe(2);
    expect(mapMatchCount(roles, [], ['sql'], '')).toBe(2);
    expect(mapMatchCount(roles, [], [], '')).toBe(0);
  });
});

describe('presentation and tracker', () => {
  it('uses Sofia calendar days across the DST change', () => {
    const now = new Date('2026-03-29T21:02:00Z');
    expect(daysAgo('2026-03-28T22:00:00Z', now)).toBe(1);
    expect(isLive({ status: 'open', closes_at: '2026-03-29' }, now)).toBe(false);
    expect(isLive({ status: 'open', closes_at: '2026-03-30' }, now)).toBe(true);
    expect(isLive({ status: 'closed', closes_at: null }, now)).toBe(false);
  });

  it('marks listings from the last 48 hours as new', () => {
    const now = Date.parse('2026-11-27T12:00:00Z');
    expect(isFresh('2026-11-26T12:00:00Z', now)).toBe(true);
    expect(isFresh('2026-11-25T11:00:00Z', now)).toBe(false);
  });

  it('translates common pay words in English only', () => {
    const labels = { paid: 'Paid', unpaid: 'Unpaid' };
    expect(formatPay({ paid: true, pay_text: '20 лв. на час' }, 'en', labels)).toBe('20 BGN per hour');
    expect(formatPay({ paid: true, pay_text: '20 лв. на час' }, 'bg', labels)).toBe('20 лв. на час');
    expect(formatPay({ paid: true, pay_text: ' ' }, 'en', labels)).toBe('Paid');
    expect(formatPay({ paid: false, pay_text: '900' }, 'en', labels)).toBe('Unpaid');
  });

  it('draws stable logo initials and tones', () => {
    expect(companyInitials('„Pixel Studio“')).toBe('PS');
    expect(companyInitials('Acme')).toBe('AC');
    expect(logoTone('Pixel Studio', 6)).toBe(logoTone('Pixel Studio', 6));
  });

  it('only permits withdrawal before an offer', () => {
    expect(APPLICATION_STATUSES.filter(canWithdraw)).toEqual(['applied', 'viewed', 'interview']);
  });

  it('counts the letter like the website and recognises the sent redirect', () => {
    expect(letterLength('a\r\nb')).toBe(3);
    expect(isSentRedirect('/applications?notice=sent')).toBe(true);
    expect(isSentRedirect('/applications?notice=withdrawn')).toBe(false);
    expect(isUuid('2f1b7c1e-3d4a-4b5c-8d9e-0a1b2c3d4e5f')).toBe(true);
    expect(isUuid('../etc')).toBe(false);
  });
});

describe('websiteHost', () => {
  it('shows the host of a company website without www', () => {
    expect(websiteHost('https://www.acme.example/team')).toBe('acme.example');
    expect(websiteHost('http://acme.example')).toBe('acme.example');
    expect(websiteHost('not a link')).toBe('not a link');
  });
});

