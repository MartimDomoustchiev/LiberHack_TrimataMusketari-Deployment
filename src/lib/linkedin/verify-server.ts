import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { ApifyError, apifyConfigured, runSync } from "@/lib/apify/client";
import { CHECK_ACTOR, CHECK_TIMEOUT_MS, EMAIL_ACTOR, hasProfileItem, profileUsernameFromLookup, sameProfile } from "@/lib/linkedin/verify";

/** A random token for the confirmation link. Only its hash is kept on the server. */
export function newConfirmToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashConfirmToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type ApifyCheck = { ok: true } | { ok: false; error: "not-configured" | "not-found" | "unreachable" };

/** Step 1: the LinkedIn profile exists (one paid run of the profile actor). */
export async function profileExists(username: string): Promise<ApifyCheck> {
  if (!apifyConfigured()) return { ok: false, error: "not-configured" };
  try {
    const items = await runSync(CHECK_ACTOR, { usernames: [username] }, { timeoutMs: CHECK_TIMEOUT_MS, maxItems: 1 });
    return hasProfileItem(items) ? { ok: true } : { ok: false, error: "not-found" };
  } catch (err) {
    if (err instanceof ApifyError && err.kind === "not-configured") return { ok: false, error: "not-configured" };
    return { ok: false, error: "unreachable" };
  }
}

/**
 * Step 2: the LinkedIn profile that belongs to the email is the one the person gave. Only a yes or no leaves this
 * function: the actor's answer (name, company, ...) is never stored.
 */
export async function emailLinksTo(email: string, username: string): Promise<{ ok: true; match: boolean } | { ok: false; error: "not-configured" | "unreachable" }> {
  if (!apifyConfigured()) return { ok: false, error: "not-configured" };
  try {
    const items = await runSync(EMAIL_ACTOR, { emails: [email] }, { timeoutMs: CHECK_TIMEOUT_MS, maxItems: 1 });
    const found = profileUsernameFromLookup(items, email);
    return { ok: true, match: found !== null && sameProfile(found, username) };
  } catch (err) {
    if (err instanceof ApifyError && err.kind === "not-configured") return { ok: false, error: "not-configured" };
    return { ok: false, error: "unreachable" };
  }
}
