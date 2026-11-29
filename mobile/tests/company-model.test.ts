import { describe, expect, it } from 'vitest';
import {
  companyNameProblem, conversationCounts, draftFromListing, emptyDraft, listingFields, listingProblem, listingState,
  OWNER_CODE, outcomeFromRedirect, type ListingDraft, websiteProblem,
} from '../src/features/company/model';
import type { Listing } from '../src/features/internships/listings';
import { strings } from '../src/features/company/strings';

const TODAY = '2026-11-29';
const COMPANY = 'c1';

function ready(patch: Partial<ListingDraft> = {}): ListingDraft {
  return { ...emptyDraft(), title: 'Junior designer', category: 'design', description: 'x'.repeat(40), ...patch };
}

describe('listingProblem (the website\'s saveListing checks)', () => {
  it('accepts a complete listing', () => {
    expect(listingProblem(ready(), TODAY)).toBeNull();
  });

  it('asks for a title of at least 3 characters, a category and a description of at least 30', () => {
    expect(listingProblem(ready({ title: ' ab ' }), TODAY)).toBe('title');
    expect(listingProblem(ready({ category: '' }), TODAY)).toBe('category');
    expect(listingProblem(ready({ description: 'short' }), TODAY)).toBe('description');
    expect(listingProblem(ready({ description: 'x'.repeat(30) }), TODAY)).toBeNull();
  });

  it('accepts no closing date, today and later, and refuses past dates and bad formats', () => {
    expect(listingProblem(ready({ closesAt: '' }), TODAY)).toBeNull();
    expect(listingProblem(ready({ closesAt: TODAY }), TODAY)).toBeNull();
    expect(listingProblem(ready({ closesAt: '2027-01-31' }), TODAY)).toBeNull();
    expect(listingProblem(ready({ closesAt: '2026-11-28' }), TODAY)).toBe('closes');
    expect(listingProblem(ready({ closesAt: '29.11.2026' }), TODAY)).toBe('closes');
    expect(listingProblem(ready({ closesAt: '2026-13-40' }), TODAY)).toBe('closes');
  });
});

describe('listingFields', () => {
  it('sends the company and the form fields the website\'s form sends, with checkboxes as "on" or left out', () => {
    const fields = listingFields(ready({ title: '  Junior designer ', city: ' София ', paid: true, payText: ' 1000 лв ', isSummer: true }), COMPANY);
    expect(fields).toMatchObject({
      company_id: COMPANY, title: 'Junior designer', category: 'design', kind: 'internship', city: 'София', workplace: 'onsite',
      schedule: 'full_time', pay_text: '1000 лв', paid: 'on', is_summer: 'on',
    });
    expect('id' in fields).toBe(false);
  });

  it('leaves unchecked boxes out, drops the pay text of an unpaid listing and names the listing when editing', () => {
    const fields = listingFields(ready({ paid: false, payText: '500', isSummer: false }), COMPANY, 'abc');
    expect('paid' in fields).toBe(false);
    expect('is_summer' in fields).toBe(false);
    expect(fields.pay_text).toBe('');
    expect(fields.id).toBe('abc');
  });
});

describe('draftFromListing', () => {
  it('turns a stored listing back into a draft, with empty strings for missing values', () => {
    const listing = {
      id: 'l1', company_id: COMPANY, title: 'Стаж', category: 'design', kind: 'job', city: null, workplace: 'remote',
      schedule: 'part_time', term: null, paid: false, pay_text: null, is_summer: true, closes_at: '2027-01-01',
      who_can_apply: null, skills: ['Figma', 'CSS'], description: 'd'.repeat(40),
    } as unknown as Listing;
    expect(draftFromListing(listing)).toMatchObject({
      title: 'Стаж', category: 'design', kind: 'job', city: '', workplace: 'remote', schedule: 'part_time', paid: false,
      payText: '', isSummer: true, closesAt: '2027-01-01', whoCanApply: '', skills: 'Figma, CSS',
    });
  });

  it('drops a category the app does not know', () => {
    expect(draftFromListing({ category: 'unknown', skills: [] } as unknown as Listing).category).toBe('');
  });
});

describe('outcomeFromRedirect', () => {
  it.each([
    ['/companies/c1?notice=published', { kind: 'notice', key: 'published' }],
    ['/companies/c1?notice=saved', { kind: 'notice', key: 'saved' }],
    ['/companies/c1?notice=closed', { kind: 'notice', key: 'closed' }],
    ['/companies/c1?notice=reopened', { kind: 'notice', key: 'reopened' }],
    ['/companies/c1?notice=deleted', { kind: 'notice', key: 'deleted' }],
    ['/companies/c1?error=limit', { kind: 'error', key: 'limit' }],
    ['/companies/c1?error=delete', { kind: 'error', key: 'delete' }],
  ])('reads %s', (path, expected) => {
    expect(outcomeFromRedirect(path)).toEqual(expected);
  });

  it('reads nothing from a redirect without a notice or an error, or from other pages', () => {
    expect(outcomeFromRedirect('/companies')).toBeNull();
    expect(outcomeFromRedirect('/login')).toBeNull();
  });
});

describe('conversationCounts', () => {
  it('counts different people per listing, not messages', () => {
    const counts = conversationCounts([
      { listing_id: 'l1', sender_id: 'a' }, { listing_id: 'l1', sender_id: 'a' }, { listing_id: 'l1', sender_id: 'b' },
      { listing_id: 'l2', sender_id: 'a' }, { listing_id: null, sender_id: 'c' },
    ]);
    expect(counts.get('l1')).toBe(2);
    expect(counts.get('l2')).toBe(1);
    expect(counts.size).toBe(2);
  });
});

describe('listingState', () => {
  it('tells open, expired and closed apart (Sofia days)', () => {
    const now = new Date('2026-11-29T10:00:00Z');
    expect(listingState({ status: 'open', closes_at: null }, now)).toBe('open');
    expect(listingState({ status: 'open', closes_at: '2026-11-29' }, now)).toBe('open');
    expect(listingState({ status: 'open', closes_at: '2026-11-20' }, now)).toBe('expired');
    expect(listingState({ status: 'closed', closes_at: null }, now)).toBe('closed');
  });
});

describe('company settings checks', () => {
  it('needs a name, and accepts a website written as the website accepts it', () => {
    expect(companyNameProblem('  ')).toBe('name');
    expect(companyNameProblem('Acme')).toBeNull();
    expect(websiteProblem('')).toBe(false);
    expect(websiteProblem('acme.example')).toBe(false);
    expect(websiteProblem('https://acme.example/jobs')).toBe(false);
    expect(websiteProblem('not a site')).toBe(true);
  });

  it('takes exactly 8 English letters or digits (migration 75)', () => {
    expect(OWNER_CODE.test('ABCD2345')).toBe(true);
    expect(OWNER_CODE.test('ABCD23L0')).toBe(true);
    expect(OWNER_CODE.test('ABCD234')).toBe(false);
    expect(OWNER_CODE.test('ABCD23456')).toBe(false);
    expect(OWNER_CODE.test('ABCD234я')).toBe(false);
  });
});

describe('company strings', () => {
  it('has the same keys in both languages and no emoji', () => {
    expect(Object.keys(strings.bg).sort()).toEqual(Object.keys(strings.en).sort());
    const text = JSON.stringify(strings, (_k, v) => (typeof v === 'function' ? v(2) : v));
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('writes the number of conversations in both languages, singular and plural', () => {
    expect(strings.en.talking(1)).toBe('1 conversation');
    expect(strings.en.talking(3)).toBe('3 conversations');
    expect(strings.bg.talking(1)).toBe('1 разговор');
    expect(strings.bg.talking(3)).toBe('3 разговора');
  });
});
