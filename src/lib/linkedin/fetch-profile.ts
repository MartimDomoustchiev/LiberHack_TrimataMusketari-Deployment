import "server-only";
import { runSync } from "@/lib/apify/client";
import { LINKEDIN_ACTOR, LINKEDIN_TIMEOUT_MS } from "@/lib/linkedin/limits";

/**
 * One public LinkedIn profile through the Apify actor (apimaestro/linkedin-profile-full-sections-scraper): the items it
 * returns go to factsFromActorItems. Throws on any failure (ApifyError), like every actor call.
 */
export async function fetchLinkedInProfile(username: string): Promise<unknown[]> {
  return runSync(LINKEDIN_ACTOR, { usernames: [username] }, { timeoutMs: LINKEDIN_TIMEOUT_MS, maxItems: 1 });
}
