/**
 * Internship and job listings: types, columns, board filters and the skills match, mirrored from the
 * website's src/lib/listings.ts so the app and the website show the same listings the same way.
 * Pure logic only (no React Native), unit-tested in tests/internships-*.test.ts.
 */
import { sofiaDate } from '@/lib/progress';

export const CATEGORIES = [
  'engineering', 'data', 'design', 'marketing', 'finance', 'operations',
  'research', 'hospitality', 'education', 'healthcare', 'law', 'media',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Suggestions for the city filter (people can type any city). */
export const CITIES = [
  'София', 'Пловдив', 'Варна', 'Бургас', 'Русе', 'Стара Загора', 'Велико Търново', 'Благоевград',
];

export const KINDS = ['internship', 'job'] as const;
export type Kind = (typeof KINDS)[number];
export const WORKPLACES = ['onsite', 'hybrid', 'remote'] as const;
export type Workplace = (typeof WORKPLACES)[number];
export const SCHEDULES = ['full_time', 'part_time'] as const;
export type Schedule = (typeof SCHEDULES)[number];
export const APPLICATION_STATUSES = ['applied', 'viewed', 'interview', 'offer', 'rejected', 'withdrawn'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
/** The tracker's pipeline; rejected and withdrawn applications have no pipeline. */
export const PIPELINE: ApplicationStatus[] = ['applied', 'viewed', 'interview', 'offer'];

/** The website's limit for a cover letter (src/lib/ai/cover.ts). */
export const MAX_LETTER = 3000;
/** The website cuts a message at 2000 characters (sendMessage), so the box stops there too. */
export const MAX_MESSAGE = 2000;
export const PAGE_SIZE = 12;
/** A listing counts as new for this many hours, like the website's "New" label and count. */
export const NEW_HOURS = 48;

export type Listing = {
  id: string;
  employer_id: string;
  /** The company that posts it (migration 78); the employer is who posted it. */
  company_id?: string | null;
  company: string;
  title: string;
  category: Category;
  kind: Kind;
  city: string;
  workplace: Workplace;
  schedule: Schedule;
  is_summer: boolean;
  paid: boolean;
  pay_text: string;
  term: string;
  who_can_apply: string;
  description: string;
  skills: string[];
  status: 'open' | 'closed';
  closes_at: string | null;
  created_at: string;
};

export type ListingCard = Pick<Listing,
  | 'id' | 'employer_id' | 'company' | 'title' | 'category' | 'kind' | 'city' | 'workplace' | 'schedule'
  | 'is_summer' | 'paid' | 'pay_text' | 'skills' | 'created_at'
>;

/** The listing fields the tracker embeds (website: src/app/applications/page.tsx). */
export type TrackerListing = Pick<Listing,
  'id' | 'title' | 'company' | 'city' | 'workplace' | 'paid' | 'pay_text' | 'status' | 'closes_at'
>;

export const LISTING_COLUMNS =
  'id, employer_id, company_id, company, title, category, kind, city, workplace, schedule, is_summer, paid, pay_text, '
  + 'term, who_can_apply, description, skills, status, closes_at, created_at';
export const LISTING_CARD_COLUMNS =
  'id, employer_id, company_id, company, title, category, kind, city, workplace, schedule, is_summer, paid, pay_text, '
  + 'skills, created_at';
export const TRACKER_EMBED =
  'listing:listings(id, title, company, city, workplace, paid, pay_text, status, closes_at)';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/** A listing that is open and not past its closing day (Sofia time). */
export function isLive(listing: Pick<Listing, 'status' | 'closes_at'>, now = new Date()): boolean {
  return listing.status === 'open' && (!listing.closes_at || listing.closes_at >= sofiaDate(now));
}

/** The host of a company's website without "www.", for the text of the link. */
export function websiteHost(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return link;
  }
}

export function isFresh(iso: string, now = Date.now()): boolean {
  return now - Date.parse(iso) < NEW_HOURS * 3_600_000;
}

export function hoursAgoIso(hours: number, now = Date.now()): string {
  return new Date(now - hours * 3_600_000).toISOString();
}

/** Applicants can withdraw until there is an offer (website: src/app/applications/page.tsx). */
export function canWithdraw(status: ApplicationStatus): boolean {
  return status === 'applied' || status === 'viewed' || status === 'interview';
}

// ------------------------------------------------------------------ board filters
/**
 * The website board's filters. The website has one "remote" chip; the app offers the full workplace
 * choice (on-site / hybrid / remote), and "remote" filters exactly like the website's chip.
 */
export type Filters = {
  q: string;
  category: Category | '';
  city: string;
  kind: Kind;
  workplace: Workplace | '';
  paid: boolean;
  summer: boolean;
  part: boolean;
  full: boolean;
};

export const initialFilters: Filters = {
  q: '', category: '', city: '', kind: 'internship', workplace: '',
  paid: false, summer: false, part: false, full: false,
};

export function hasFilters(f: Filters): boolean {
  return Boolean(f.q || f.category || f.city || f.workplace || f.paid || f.summer || f.part || f.full);
}

/** Every filter cleared; the internships / jobs switch stays where it is (like the website). */
export function clearedFilters(f: Filters): Filters {
  return { ...initialFilters, kind: f.kind };
}

/** Characters that would break a PostgREST or() filter or act as ilike wildcards. */
export function safeSearchTerm(q: string): string {
  return q.replace(/[,()*%_\\:."']/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Words people type for a field ("design", "дизайн", "it") and the category they mean. */
const CATEGORY_ALIASES: Record<string, Category> = {
  engineering: 'engineering', programming: 'engineering', developer: 'engineering',
  software: 'engineering', it: 'engineering', инженер: 'engineering', инженерство: 'engineering',
  програмиране: 'engineering', ит: 'engineering',
  data: 'data', ai: 'data', analytics: 'data', данни: 'data', анализ: 'data',
  design: 'design', ux: 'design', ui: 'design', дизайн: 'design',
  marketing: 'marketing', sales: 'marketing', маркетинг: 'marketing', продажби: 'marketing',
  finance: 'finance', accounting: 'finance', финанси: 'finance', счетоводство: 'finance',
  operations: 'operations', logistics: 'operations', операции: 'operations', логистика: 'operations',
  research: 'research', science: 'research', наука: 'research', изследвания: 'research',
  hospitality: 'hospitality', tourism: 'hospitality', hotel: 'hospitality', туризъм: 'hospitality',
  хотелиерство: 'hospitality',
  education: 'education', teaching: 'education', образование: 'education', обучение: 'education',
  healthcare: 'healthcare', health: 'healthcare', медицина: 'healthcare', здраве: 'healthcare',
  law: 'law', legal: 'law', право: 'law', юридически: 'law',
  media: 'media', journalism: 'media', медии: 'media', журналистика: 'media',
};

function alias(word: string): Category | null {
  return Object.hasOwn(CATEGORY_ALIASES, word) ? CATEGORY_ALIASES[word] : null;
}

/**
 * The search words of a query (3+ letters, at most 6) and, for a single word, the category it names.
 * Two-letter words such as "it", "ai" or "ux" only count when they name a category.
 */
export function searchWords(q: string): { words: string[]; category: Category | null } {
  const raw = safeSearchTerm(q).toLowerCase().split(' ').filter(Boolean).slice(0, 6);
  const category = raw.length === 1 ? alias(raw[0]) : null;
  return { words: raw.filter(word => word.length >= 3), category };
}

/** The query methods the board uses; every Supabase filter builder has them. */
type BoardQuery = {
  eq(column: string, value: string | boolean): BoardQuery;
  ilike(column: string, pattern: string): BoardQuery;
  or(filters: string): BoardQuery;
};

/**
 * The board's filters on any listings query, so the list and the "new" count describe the same
 * listings. Search looks in search_text (title, company, city, skills, description…).
 */
export function applyBoardFilters<Q>(query: Q, f: Filters, today: string): Q {
  let q = (query as unknown as BoardQuery)
    .eq('status', 'open')
    .eq('kind', f.kind)
    .or(`closes_at.is.null,closes_at.gte.${today}`);
  if (f.category) q = q.eq('category', f.category);
  const city = safeSearchTerm(f.city.trim().slice(0, 60));
  if (city) q = q.ilike('city', `%${city}%`);
  if (f.workplace) q = q.eq('workplace', f.workplace);
  if (f.paid) q = q.eq('paid', true);
  if (f.summer) q = q.eq('is_summer', true);
  if (f.part !== f.full) q = q.eq('schedule', f.part ? 'part_time' : 'full_time');
  const { words, category } = searchWords(f.q.trim().slice(0, 80));
  if (words.length === 0) {
    if (category) q = q.eq('category', category);
  } else if (words.length === 1) {
    q = q.or(`search_text.ilike.*${words[0]}*${category ? `,category.eq.${category}` : ''}`);
  } else {
    for (const word of words) q = q.ilike('search_text', `%${word}%`);
  }
  return q as unknown as Q;
}

/** Merges a further page into the list, skipping rows already shown (new listings shift pages). */
export function mergePage<T extends { id: string }>(previous: T[], page: T[]): T[] {
  const seen = new Set(previous.map(row => row.id));
  return [...previous, ...page.filter(row => !seen.has(row.id))];
}

// ------------------------------------------------------------------ match
const norm = (s: string) => s.trim().toLowerCase();

/**
 * How many of the listing's skills the person already has (from their profile and logged
 * achievements). Deterministic and explainable: no AI, no guessing.
 */
export function skillMatch(listingSkills: string[], mySkills: string[]) {
  const mine = new Set(mySkills.map(norm).filter(Boolean));
  const seen = new Set<string>();
  const have: string[] = [];
  const missing: string[] = [];
  for (const raw of listingSkills) {
    const key = norm(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    (mine.has(key) ? have : missing).push(raw.trim());
  }
  const total = have.length + missing.length;
  return { pct: total === 0 ? 0 : Math.round((have.length / total) * 100), have, missing };
}

/** Tone of a match pill, like the website's MatchPill. */
export function matchTone(pct: number): 'good' | 'fair' | 'low' {
  if (pct >= 70) return 'good';
  if (pct >= 40) return 'fair';
  return 'low';
}

/**
 * True when every missing skill (the first 5, as the website adds) already has its "Learn …" step,
 * so the "add to my path" button gives way to a note (website: src/app/internships/[id]/page.tsx).
 */
export function skillsAlreadyOnPath(missing: string[], stepTitles: string[], learnStep: (s: string) => string) {
  if (missing.length === 0) return false;
  const titles = new Set(stepTitles.map(title => title.toLowerCase()));
  return missing.slice(0, 5).every(skill => titles.has(learnStep(skill).slice(0, 80).toLowerCase()));
}

/** The field a dream job points at ("Графичен дизайнер" → design), from the board's search words. */
export function dreamCategory(dream: string): Category | null {
  const words = safeSearchTerm(dream).toLowerCase().split(' ').filter(Boolean);
  for (const word of words) {
    const exact = alias(word);
    if (exact) return exact;
    for (const key of Object.keys(CATEGORY_ALIASES)) {
      if (key.length >= 4 && word.startsWith(key)) return CATEGORY_ALIASES[key];
    }
  }
  return null;
}

/**
 * "N new internships for you" on the Map. Same set as the website dashboard's "Internships for you"
 * (the 40 newest live listings, minus the ones already applied to), narrowed to internships that
 * match the person: at least one skill in common, or the field of their dream job.
 */
export function mapMatchCount(
  roles: Pick<ListingCard, 'id' | 'kind' | 'category' | 'skills'>[],
  appliedListingIds: string[],
  skills: string[],
  dream: string,
): number {
  const applied = new Set(appliedListingIds);
  const field = dreamCategory(dream);
  return roles.filter(role => {
    if (role.kind !== 'internship' || applied.has(role.id)) return false;
    return skillMatch(role.skills, skills).have.length > 0 || role.category === field;
  }).length;
}

// ------------------------------------------------------------------ presentation
/** "Posted N days ago", counted in Sofia calendar days. */
export function daysAgo(iso: string, now = new Date()): number {
  const posted = sofiaDate(iso);
  const today = sofiaDate(now);
  return Math.max(0, Math.round((Date.parse(today) - Date.parse(posted)) / 86_400_000));
}

/** Two letters for a company logo tile. */
export function companyInitials(name: string): string {
  const words = name.replace(/["'„“”]/g, '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** A stable index for the logo tile colour (website: CompanyLogo). */
export function logoTone(name: string, tones: number): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % tones;
}

/** Whole Bulgarian words and phrases employers often type in the pay field, and their English form. */
const PAY_WORDS: [string, string][] = [
  ['на час', 'per hour'], ['на ден', 'per day'], ['на седмица', 'per week'], ['на месец', 'per month'],
  ['на година', 'per year'], ['месечно', 'per month'], ['годишно', 'per year'],
  ['по договаряне', 'negotiable'], ['бруто', 'gross'], ['нето', 'net'], ['квартира', 'accommodation'],
  ['храна', 'meals'], ['транспорт', 'transport'], ['бонуси', 'bonuses'], ['бонус', 'bonus'],
  ['лв.', 'BGN'], ['лв', 'BGN'],
];

/**
 * The pay line as shown to a person. Employers type it as free text (often in Bulgarian), so in English
 * the common words are translated; text that doesn't match passes through unchanged.
 */
export function formatPay(
  listing: { paid: boolean; pay_text: string },
  language: 'bg' | 'en',
  labels: { paid: string; unpaid: string },
): string {
  if (!listing.paid) return labels.unpaid;
  const text = listing.pay_text.trim();
  if (!text) return labels.paid;
  if (language !== 'en') return text;
  let out = text;
  for (const [bg, en] of PAY_WORDS) {
    const escaped = bg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu'), en);
  }
  return out;
}

/** The cover letter as the website counts it: a Windows line break is one character. */
export function letterLength(letter: string): number {
  return letter.replace(/\r\n/g, '\n').length;
}

/** The website's applyToListing finishes with a redirect to the tracker when the application is sent. */
export function isSentRedirect(path: string): boolean {
  return path.startsWith('/applications') && path.includes('notice=sent');
}
