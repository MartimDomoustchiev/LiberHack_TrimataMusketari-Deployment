import { describe, expect, it } from 'vitest';
import {
  avatarUrl, discoverableFields, displayValue, formFields, initials, nameKeys, nameProblem, profileDraft,
  profileKeys, type SettingsProfile,
} from '../src/features/settings/profile';
import { strings } from '../src/features/settings/strings';

const profile: SettingsProfile = {
  id: 'u1',
  role: 'youth',
  onboarded: true,
  full_name: 'Теодора Иванова Петрова',
  first_name: 'Теодора',
  middle_name: null,
  last_name: 'Петрова',
  headline: 'Бъдещ дизайнер',
  bio: '',
  city: 'Пловдив',
  declared_skills: ['Figma', 'Илюстрация'],
  company_name: null,
  is_discoverable: false,
  avatar_path: null,
};

function name(first_name: string, middle_name: string, last_name: string) {
  return { first_name, middle_name, last_name };
}

describe('profileDraft and formFields', () => {
  it('fills the form like the website does (empty for null, skills joined with commas)', () => {
    const draft = profileDraft(profile);
    expect(draft.middle_name).toBe('');
    expect(draft.skills).toBe('Figma, Илюстрация');
    expect(draft.dream).toBe('');
  });
  it('sends exactly the field names the website actions read', () => {
    const draft = profileDraft(profile);
    const names = formFields(draft, nameKeys);
    expect(names).toEqual({ first_name: 'Теодора', middle_name: '', last_name: 'Петрова' });
    expect(Object.keys(formFields(draft, profileKeys))).toEqual(['headline', 'city', 'bio', 'skills']);
  });
});

describe('nameProblem (mirror of checkNameParts)', () => {
  it('accepts names in any alphabet, with hyphens and apostrophes, and an empty middle name', () => {
    expect(nameProblem(name('Анна-Мария', '', 'Петрова'))).toBeNull();
    expect(nameProblem(name("O'Brien", 'Lee', 'Smith'))).toBeNull();
    expect(nameProblem(name('  Мария ', '  ', ' Иванова'))).toBeNull();
  });
  it('names the first part the website would refuse', () => {
    expect(nameProblem(name('М', '', 'Петрова'))).toBe('first');
    expect(nameProblem(name('Мария', 'П.', 'Петрова'))).toBe('middle');
    expect(nameProblem(name('Мария', '', 'Петр0ва'))).toBe('last');
    expect(nameProblem(name('Мария', '', ''))).toBe('last');
    expect(nameProblem(name('Мария--Анна', '', 'Петрова'))).toBe('first');
    expect(nameProblem(name('a'.repeat(41), '', 'Петрова'))).toBe('first');
  });
});

describe('discoverableFields', () => {
  it('sends "on" when visible and nothing when hidden, like an HTML checkbox', () => {
    expect(discoverableFields(true)).toEqual({ is_discoverable: 'on' });
    expect(discoverableFields(false)).toEqual({});
  });
});

describe('avatarUrl, initials and displayValue', () => {
  it('builds the public avatars URL like the website', () => {
    expect(avatarUrl('u1/a.png', 'https://x.supabase.co/')).toBe(
      'https://x.supabase.co/storage/v1/object/public/avatars/u1/a.png');
    expect(avatarUrl(null, 'https://x.supabase.co')).toBeNull();
    expect(avatarUrl('u1/a.png', '')).toBeNull();
  });
  it('uses the first and last initial', () => {
    expect(initials('Теодора Иванова Петрова')).toBe('ТП');
    expect(initials('viktor')).toBe('V');
    expect(initials('  ')).toBe('?');
  });
  it('shows "Not set" for empty values', () => {
    expect(displayValue('  ', strings.en.notSet)).toBe('Not set');
    expect(displayValue('Sofia', strings.en.notSet)).toBe('Sofia');
  });
});

describe('strings', () => {
  it('has the same keys in Bulgarian and English', () => {
    expect(Object.keys(strings.bg).sort()).toEqual(Object.keys(strings.en).sort());
    expect(strings.bg.ideas).toHaveLength(strings.en.ideas.length);
  });
});
