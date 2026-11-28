/**
 * Links in the certificate catalog and the credential link a user pastes. Pure: no Next.js, no server-only.
 */

/**
 * The domains each issuer's OFFICIAL pages may be on. A catalog entry's `issuerUrl` must be https and its host must
 * be one of its own issuer's domains, exactly or as a subdomain (never a substring match: `notcisco.com` and
 * `grow.google.evil.com` are refused). Adding an issuer here is a code change, so it is reviewed.
 */
export const ISSUER_DOMAINS: Readonly<Record<string, readonly string[]>> = {
  Google: ["grow.google"],
  Microsoft: ["microsoft.com"],
  AWS: ["aws.amazon.com"],
  Cisco: ["cisco.com"],
  CompTIA: ["comptia.org"],
  PMI: ["pmi.org"],
  Adobe: ["adobe.com"],
  "Cambridge English": ["cambridgeenglish.org"],
};

/** exact host, or a subdomain of it. */
export function hostMatches(host: string, domain: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  const d = domain.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}

/** A parsed https URL without a username or password, or null. */
function plainHttps(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || !url.hostname) return null;
  return url;
}

/** Is this https link on one of the allowed issuer domains (of `issuer` when given, otherwise of any issuer)? */
export function isAllowedIssuerUrl(value: string, issuer?: string): boolean {
  const url = plainHttps(value);
  if (!url) return false;
  const domains = issuer === undefined ? Object.values(ISSUER_DOMAINS).flat() : (ISSUER_DOMAINS[issuer] ?? []);
  return domains.some((d) => hostMatches(url.hostname, d));
}

/** The link to put in an `href` for the issuer's official page: the URL as a string, or null when it is not allowed. */
export function safeIssuerHref(value: string, issuer: string): string | null {
  return isAllowedIssuerUrl(value, issuer) ? new URL(value).toString() : null;
}

// ---------------------------------------------------------------- the credential link a user pastes ("I have it")

export const CREDENTIAL_URL_MAX = 500;
export type CredentialUrlResult = { ok: true; url: string } | { ok: false; reason: "empty" | "too_long" | "not_https" | "credentials" | "invalid" };

/** Names that are reserved or only exist inside a private network: never a real credential page. */
const RESERVED_TLDS = new Set(["local", "localhost", "internal", "test", "example", "invalid", "lan", "home", "corp", "intranet", "onion"]);

/**
 * Is this a plausible public host name? It cannot know whether the name really exists (no look-up is made, on purpose),
 * but it refuses the obvious junk: no dot ("localhost", also with a trailing dot), a bare IP address, empty or
 * malformed labels, a one-letter or non-alphabetic top level ("a.b", "x.123") and reserved private-network names.
 */
function isPlausiblePublicHost(rawHost: string): boolean {
  const host = rawHost.replace(/\.$/, "").toLowerCase();
  if (!host || host.startsWith("[") || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((l) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) return false;
  const tld = labels[labels.length - 1];
  if (RESERVED_TLDS.has(tld)) return false;
  return /^[a-z]{2,24}$/.test(tld) || /^xn--[a-z0-9-]{2,59}$/.test(tld);
}

/**
 * Checks the link to someone's certificate (a Credly page, the issuer's verification page, ...). It is only checked,
 * never opened and never stored: https only, at most 500 characters, no username or password in it, and a host name that
 * looks like a real public one (see `isPlausiblePublicHost`). That is a sanity check on what was typed, not proof that
 * the page exists or that it belongs to this person.
 */
export function parseCredentialUrl(raw: string): CredentialUrlResult {
  const value = raw.trim();
  if (!value) return { ok: false, reason: "empty" };
  if (value.length > CREDENTIAL_URL_MAX) return { ok: false, reason: "too_long" };
  // spaces and control characters have no place in a link (new URL() would silently encode them)
  if ([...value].some((ch) => ch.charCodeAt(0) <= 32 || ch.charCodeAt(0) === 127)) return { ok: false, reason: "invalid" };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (url.protocol !== "https:") return { ok: false, reason: "not_https" };
  if (url.username || url.password) return { ok: false, reason: "credentials" };
  if (!isPlausiblePublicHost(url.hostname)) return { ok: false, reason: "invalid" };
  return { ok: true, url: url.toString() };
}
