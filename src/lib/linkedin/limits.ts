/** Constants and the pure rules of the LinkedIn import. No Next.js, no server-only: unit-tested. */

/** The Apify actor that reads one public LinkedIn profile (about 1 cent per profile). */
export const LINKEDIN_ACTOR = "apimaestro/linkedin-profile-full-sections-scraper";

/** The actor is allowed up to two minutes. */
export const LINKEDIN_TIMEOUT_MS = 120_000;

/** One import per user per day: every profile read costs money. */
export const IMPORT_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const SKEW_MS = 5 * 60 * 1000;

/**
 * Paid scrape attempts per user in a rolling 24 hours. EVERY call of the actor counts, also one that fails, finds
 * nothing or cannot be saved: the saved row alone cannot limit it, because a bad answer leaves no row and could be
 * retried (and paid for) without end. Before the Apify cap migration, the fallback counts `ai_usage` under SCRAPE_ROUTE.
 */
export const SCRAPE_ATTEMPTS_PER_DAY = 3;
/** The `ai_usage.route` of an attempt (free text, 20 characters at most). */
export const SCRAPE_ROUTE = "linkedin_url";

/** A new URL import may not hold less than this share of what the last import held (see `isMuchThinner`). */
export const THINNER_RATIO = 0.5;

/**
 * A re-import that found far less than the stored one (a private profile showing a stub, a half-loaded page) must not
 * silently replace it: that would wipe good data and its evidence. A genuinely smaller profile can still be imported
 * from the PDF. `previous` 0 means "nothing stored to protect".
 */
export function isMuchThinner(previous: number, next: number): boolean {
  return previous > 0 && next < previous * THINNER_RATIO;
}

/**
 * The actor's input. `includeEmail: false` so contact details are never even requested.
 * UNVERIFIED: whether the actor wants the decoded or the percent-encoded username for non-Latin usernames is not known.
 */
export function actorInput(username: string): { usernames: string[]; includeEmail: false } {
  return { usernames: [username], includeEmail: false };
}

/**
 * Whole hours left before the next import is allowed (at least 1), or 0 when it is allowed now.
 * An unreadable `fetchedAt` is treated as "allowed": a bad row must never lock someone out for good. A time a few
 * minutes in the future is clock skew between servers and counts as "just now"; one further ahead is a bad row.
 */
export function cooldownHoursLeft(fetchedAt: string | null | undefined, now: Date): number {
  if (!fetchedAt) return 0;
  const at = Date.parse(fetchedAt);
  if (!Number.isFinite(at)) return 0;
  let age = now.getTime() - at;
  if (age < 0) {
    if (age < -SKEW_MS) return 0;
    age = 0;
  }
  if (age >= IMPORT_COOLDOWN_MS) return 0;
  return Math.max(1, Math.ceil((IMPORT_COOLDOWN_MS - age) / 3_600_000));
}

