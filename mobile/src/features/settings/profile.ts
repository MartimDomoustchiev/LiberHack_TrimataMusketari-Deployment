/** The signed-in person's profile, read with the website's PROFILE_COLUMNS (src/lib/profile-columns.ts). */
export type SettingsProfile = {
  id: string;
  role: 'youth' | 'experienced' | 'employer';
  onboarded: boolean;
  full_name: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  headline: string;
  bio: string;
  city: string;
  declared_skills: string[];
  /** A person with a company (Settings) gets "My company" and can post listings; empty = no company. */
  company_name: string | null;
  is_discoverable: boolean;
  avatar_path: string | null;
};

/** Same list as PROFILE_COLUMNS on the website; never select anything it does not. */
export const PROFILE_COLUMNS =
  'id, role, full_name, first_name, middle_name, last_name, headline, bio, city, ' +
  'company_name, declared_skills, skills, open_to, is_discoverable, onboarded, created_at, ' +
  'is_verified, plan, avatar_path, is_anonymous';

/** Form field names, exactly as the website's forms send them (str(formData, "…") in actions/profile.ts). */
export const nameKeys = ['first_name', 'middle_name', 'last_name'] as const;
export const profileKeys = ['headline', 'city', 'bio', 'skills'] as const;
/** The company name is saved on its own (changeCompany); the website cuts it at 100 characters. */
export const COMPANY_MAX = 100;
export const COMPANY_ABOUT_MAX = 1000;
export const COMPANY_WEBSITE_MAX = 200;
export type NameKey = (typeof nameKeys)[number];
export type ProfileKey = (typeof profileKeys)[number];
export type FieldKey = NameKey | ProfileKey | 'dream';
export type Draft = Record<FieldKey, string>;

/** The limits the server cuts to (NAME_PART_MAX, str(..., max), MAX_DREAM_LENGTH). */
export const maxLength: Record<FieldKey, number> = {
  first_name: 40, middle_name: 40, last_name: 40, headline: 120, city: 80, bio: 1000, skills: 600, dream: 120,
};

export function profileDraft(profile: SettingsProfile): Draft {
  return {
    first_name: profile.first_name ?? '',
    middle_name: profile.middle_name ?? '',
    last_name: profile.last_name ?? '',
    headline: profile.headline ?? '',
    city: profile.city ?? '',
    bio: profile.bio ?? '',
    skills: (profile.declared_skills ?? []).join(', '),
    dream: '',
  };
}

export function formFields(draft: Draft, keys: readonly FieldKey[]): Record<string, string> {
  return Object.fromEntries(keys.map(key => [key, draft[key]]));
}

// ------------------------------------------------------------------ names (mirror of src/lib/names.ts)
export type NamePart = 'first' | 'middle' | 'last';

const WORD = /^(?=(?:.*\p{L}){2})\p{L}+(?:[-'’]\p{L}+)*$/u;

function cleanName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function isValidNamePart(raw: string): boolean {
  const part = cleanName(raw);
  return part.length <= maxLength.first_name && WORD.test(part);
}

/**
 * The first name part the website would refuse, or null when the name is fine.
 * Letters of any alphabet, at least two; a single hyphen or apostrophe may join pieces.
 */
export function nameProblem(draft: Pick<Draft, NameKey>): NamePart | null {
  if (!isValidNamePart(draft.first_name)) return 'first';
  if (cleanName(draft.middle_name) && !isValidNamePart(draft.middle_name)) return 'middle';
  if (!isValidNamePart(draft.last_name)) return 'last';
  return null;
}

export const nameErrorKey = {
  first: 'errNameFirst',
  middle: 'errNameMiddle',
  last: 'errNameLast',
} as const satisfies Record<NamePart, string>;

// ------------------------------------------------------------------ visibility and photo
/** The website's checkbox sends "on" when ticked and nothing at all when not. */
export function discoverableFields(visible: boolean): Record<string, string> {
  return visible ? { is_discoverable: 'on' } : {};
}

/** Public URL of a photo in the `avatars` bucket, built like avatarUrl() in src/lib/anonymous.ts. */
export function avatarUrl(path: string | null | undefined, base = process.env.EXPO_PUBLIC_SUPABASE_URL) {
  return path && base ? `${base.replace(/\/$/, '')}/storage/v1/object/public/avatars/${path}` : null;
}

export function initials(name: string | null | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map(part => Array.from(part)[0]).join('').toUpperCase() || '?';
}

/** "Not set" for empty values, like the website's settings rows. */
export function displayValue(value: string, empty: string) {
  return value.trim() ? value : empty;
}
