import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed link for changing the sign-in email. Supabase's own change links cannot be confirmed when
 * "Secure email change" is on, so the app issues its own: the link goes to the NEW address, is signed,
 * expires, names the account and the OLD address, and is applied only by the signed-in owner. Once the
 * email has changed the old address no longer matches, so the link cannot be used a second time.
 */
export type EmailChangeClaims = { uid: string; from: string; to: string };

const MAX_AGE_MS = 60 * 60 * 1000;

function key(secret: string): Buffer {
  return createHmac("sha256", secret).update("oneforall-email-change-v1").digest();
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function signEmailChange(claims: EmailChangeClaims, secret: string, now = Date.now()): string {
  const payload = b64(JSON.stringify({ u: claims.uid, f: claims.from, t: claims.to, x: now + MAX_AGE_MS }));
  const sig = b64(createHmac("sha256", key(secret)).update(payload).digest());
  return `${payload}.${sig}`;
}

export function verifyEmailChange(token: string, secret: string, now = Date.now()): EmailChangeClaims | null {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const expected = createHmac("sha256", key(secret)).update(payload).digest();
  let given: Buffer;
  try {
    given = Buffer.from(sig, "base64url");
  } catch {
    return null;
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const c = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { u?: unknown; f?: unknown; t?: unknown; x?: unknown };
    if (typeof c.u !== "string" || typeof c.f !== "string" || typeof c.t !== "string" || typeof c.x !== "number") return null;
    if (c.x < now) return null;
    return { uid: c.u, from: c.f, to: c.t };
  } catch {
    return null;
  }
}
