/**
 * The only LinkedIn address the import accepts: https://linkedin.com/in/<username> or
 * https://<www|two-letter country>.linkedin.com/in/<username>, with an optional trailing slash, query or hash.
 *
 * The check runs on the RAW text, not on `new URL()`, because the URL parser quietly "repairs" hostile input:
 * `https:/linkedin.com/in/x`, backslashes, `/in/../in/x`, userinfo (`linkedin.com@evil.com`) and full-width
 * letters all end up looking like linkedin.com. Anything that is not exactly the shape above is refused.
 *
 * Pure (no Next.js, no server-only), so it is unit-tested with a list of hostile inputs.
 */

export const LINKEDIN_USERNAME_MIN = 3;
export const LINKEDIN_USERNAME_MAX = 100;
/** A 100-letter Cyrillic username is about 600 characters once it is percent-encoded. */
const MAX_INPUT_LENGTH = 800;

/** https://(authority)(path)(?query)(#hash): no whitespace, no backslash and no control characters anywhere. */
const SHAPE = /^https:\/\/([^/?#]+)(\/[^?#]*)?(?:\?[^#]*)?(?:#.*)?$/i;
const HOST = /^(?:linkedin\.com|(?:www|m|[a-z]{2})\.linkedin\.com)$/i;
const PATH = /^\/in\/([^/]+)\/?$/;
/** After decoding: letters and digits of any alphabet, and hyphens inside. */
const USERNAME = /^[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?$/u;

export type LinkedInTarget = {
  /** The decoded username, as it is sent to the actor. */
  username: string;
  /** The address we store: always the https://www.linkedin.com/in/<username> form, without the pasted query or hash. */
  url: string;
};

/** Returns the username and canonical address, or null for anything that is not a plain LinkedIn profile link. */
export function parseLinkedInUrl(input: unknown): LinkedInTarget | null {
  if (typeof input !== "string") return null;
  const pasted = input.trim();
  const raw = /^(?:(?:www|m|[a-z]{2})\.)?linkedin\.com\//i.test(pasted) ? `https://${pasted}` : pasted;
  if (raw.length === 0 || raw.length > MAX_INPUT_LENGTH) return null;
  if (/[\s\\\u0000-\u001f\u007f-\u009f]/.test(raw)) return null;

  const shape = SHAPE.exec(raw);
  if (!shape) return null;
  const [, authority, path = ""] = shape;
  // the authority must be exactly a LinkedIn host: no userinfo ("@"), no port (":"), no trailing dot, no look-alike letters
  if (!HOST.test(authority)) return null;
  const match = PATH.exec(path);
  if (!match) return null;

  let username: string;
  try {
    username = decodeURIComponent(match[1]).normalize("NFC");
  } catch {
    return null; // malformed percent-encoding
  }
  const length = Array.from(username).length;
  if (length < LINKEDIN_USERNAME_MIN || length > LINKEDIN_USERNAME_MAX) return null;
  if (!USERNAME.test(username)) return null; // also refuses a decoded "/", ".", "%", NUL and "..", so nothing can escape /in/

  return { username, url: `https://www.linkedin.com/in/${encodeURIComponent(username)}` };
}

/** Shorthand: the username, or null. */
export function extractLinkedInUsername(input: unknown): string | null {
  return parseLinkedInUrl(input)?.username ?? null;
}
