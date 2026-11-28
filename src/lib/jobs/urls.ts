/** Small URL and id helpers for the job pages. Pure. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Longest link we look at. Pasted text is cut before it is searched. */
export const MAX_LINK_LENGTH = 2000;
const MAX_SHARED_TEXT = 4000;

/**
 * A link that is safe to put in an href that opens another site: https only, no user name or password, no odd
 * port, a sensible length. Returns the normalised link, or null. Scraped data is never trusted to be a link.
 */
export function safeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || value.length > MAX_LINK_LENGTH) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * The first https link in a piece of text. Android's share sheet often puts the link in the `text` field, mixed
 * with other words ("Look at this: https://dev.bg/x ."). Only https links count: `http:`, `javascript:` and the like
 * are never picked up, and the result is checked with the URL parser again. The text is cut first, so a huge shared
 * text costs nothing.
 */
export function extractFirstHttpsUrl(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const slice = text.slice(0, MAX_SHARED_TEXT);
  // not preceded by a letter, digit or slash: a link inside another link ("http://x/https://y") is not a link of its own
  const re = /(?<![A-Za-z0-9/])https:\/\/[^\s<>"'`]+/gi;
  for (const match of slice.matchAll(re)) {
    const candidate = match[0].replace(/[.,;:!?)\]}>»”’]+$/u, "");
    const safe = safeHttpsUrl(candidate);
    if (safe) return safe;
  }
  return null;
}
