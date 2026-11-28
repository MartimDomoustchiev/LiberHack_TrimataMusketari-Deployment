import type { Language } from '@/lib/i18n';
import type { Kind } from './listings';

/**
 * Outbound search links to other job sites. The app only opens each site in the user's browser with
 * their search typed in; it never fetches, copies or shows anything from them. That is deliberate:
 * LinkedIn forbids automated access, jobs.bg blocks bots, and zaplata.bg's terms forbid republishing
 * its ads without written consent.
 */
export const JOB_SITES = ['linkedin', 'jobsbg', 'zaplata'] as const;
export type JobSite = (typeof JOB_SITES)[number];

export const SITE_NAMES: Record<JobSite, string> = {
  linkedin: 'LinkedIn',
  jobsbg: 'jobs.bg',
  zaplata: 'zaplata.bg',
};

const MAX_QUERY = 80;
// "стаж" alone also means "years of experience" in job ads, so Bulgarian searches use "стажант" (intern)
const INTERN_WORD = { bg: 'стажант', en: 'internship' } as const;
const HAS_INTERN_WORD = /стаж|intern/i;

/** Trimmed, single-spaced, no control characters, at most 80 characters. */
export function cleanQuery(text: string | null | undefined): string {
  // eslint-disable-next-line no-control-regex
  return (text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY).trim();
}

/** What to search for: the typed text, else the user's dream job; the internship tab adds the word for it. */
export function searchQuery(
  typed: string | null | undefined, dream: string | null | undefined, kind: Kind, language: Language,
): string {
  const base = cleanQuery(typed) || cleanQuery(dream);
  if (!base || kind !== 'internship' || HAS_INTERN_WORD.test(base)) return base;
  return cleanQuery(`${base} ${INTERN_WORD[language]}`);
}

/**
 * The site's own search page for `query` (its home page when the query is empty).
 * - LinkedIn: public job search, Bulgaria.
 * - zaplata.bg: exactly the search URL its home page declares for linking (schema.org SearchAction target
 *   `https://www.zaplata.bg/search/?q={search_term_string}&go=`).
 * - jobs.bg: its long-standing front_job_search.php; its pages sit behind a bot check, so the format could
 *   not be tested from here. If it ever changes, the link still opens jobs.bg.
 */
export function jobSearchUrl(site: JobSite, query: string): string {
  const q = cleanQuery(query);
  const encoded = encodeURIComponent(q);
  switch (site) {
    case 'linkedin':
      return `https://www.linkedin.com/jobs/search/?${q ? `keywords=${encoded}&` : ''}location=Bulgaria`;
    case 'jobsbg':
      return q ? `https://www.jobs.bg/front_job_search.php?keywords%5B%5D=${encoded}` : 'https://www.jobs.bg/';
    case 'zaplata':
      return q ? `https://www.zaplata.bg/search/?q=${encoded}&go=` : 'https://www.zaplata.bg/';
  }
}
