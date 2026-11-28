import { runSync } from "@/lib/apify/client";
import { LINKEDIN_ACTOR, LINKEDIN_TIMEOUT_MS, actorInput } from "@/lib/linkedin/limits";

/**
 * Reads one public LinkedIn profile through the Apify actor (a one-off run that waits for the result, up to 120 s).
 * The token goes only in the Authorization header (see src/lib/apify/client.ts). Throws ApifyError; callers show
 * their own friendly message and never the error text.
 *
 * `maxItems: 3` caps the charged results while leaving room in case the actor splits one profile over a few items
 * (its output shape is not confirmed); the parser looks at the first three items.
 * Only import this from server code. `opts` lets tests inject `fetch` and a token.
 */
export function fetchLinkedInProfile(username: string, opts: { fetchImpl?: typeof fetch; token?: string } = {}): Promise<unknown[]> {
  return runSync(LINKEDIN_ACTOR, actorInput(username), { timeoutMs: LINKEDIN_TIMEOUT_MS, maxItems: 3, ...opts });
}
