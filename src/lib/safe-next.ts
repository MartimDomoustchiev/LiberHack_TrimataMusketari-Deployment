/**
 * Only allow redirects to a path on this site (blocks open redirects like //evil.com).
 * Browsers and the URL parser silently drop tabs and line breaks, so "/<tab>/evil.com" would become
 * "//evil.com": control characters are refused outright, and the result must still parse to this origin.
 */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  try {
    if (new URL(next, "http://site.invalid").origin !== "http://site.invalid") return fallback;
  } catch {
    return fallback;
  }
  return next;
}

/**
 * Where to go after signing in: the page the person wanted, but never back to a sign-in or email-link page
 * (that would loop), except the link that confirms a new email address, which needs them signed in.
 */
export function afterSignInTarget(next: string | null | undefined): string {
  const target = safeNext(next);
  if (/^\/auth\/email-change(\/|\?|$)/.test(target)) return target;
  return /^\/(login|signup|auth)\b/.test(target) ? "/dashboard" : target;
}
