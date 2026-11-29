/**
 * The pure rules of linking a LinkedIn profile to the account: which Apify actor answers what, the daily cap, the
 * confirmation window and how a lookup answer is read. No Next.js, no server-only: unit-tested (tests/linkedin-verify.test.ts).
 */
import { extractLinkedInUsername } from "@/lib/linkedin/url";

/** Reads one public LinkedIn profile: proves that the profile exists (the same actor as the LinkedIn import). */
export const CHECK_ACTOR = "apimaestro/linkedin-profile-full-sections-scraper";
/** Looks up the LinkedIn profile that belongs to an email. Only exact matches come back. */
export const EMAIL_ACTOR = "oday/mawsool-email-linkedin-lookup";
/** The actor may take up to two minutes. */
export const CHECK_TIMEOUT_MS = 120_000;
/** Paid checks per person in a rolling 24 hours: every call counts, also one that fails or finds nothing. */
export const CHECKS_PER_DAY = 100;
/** The confirmation link works for an hour and only once. */
export const CONFIRM_TTL_MS = 60 * 60 * 1000;

export function checksLeft(recent: number, limit = CHECKS_PER_DAY): boolean {
  return recent < limit;
}

export function isEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function sameProfile(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * The LinkedIn username that a lookup answer gives for this email. An item that names another email is ignored; an
 * item without an email is taken as the answer for the one asked. Returns null when there is no LinkedIn profile.
 */
export function profileUsernameFromLookup(items: unknown[], email: string): string | null {
  const wanted = email.trim().toLowerCase();
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.email === "string" && row.email.trim().toLowerCase() !== wanted) continue;
    const url = [row.linkedinUrl, row.linkedin_url, row.profileUrl, row.profile_url, row.url].find(
      (value) => typeof value === "string" && value.length > 0,
    );
    if (typeof url === "string") return extractLinkedInUsername(url);
  }
  return null;
}

/** A check answer counts only when the actor returned at least one item that is not an error. */
export function hasProfileItem(items: unknown[]): boolean {
  return items.some((item) => item !== null && typeof item === "object" && !("error" in item));
}
