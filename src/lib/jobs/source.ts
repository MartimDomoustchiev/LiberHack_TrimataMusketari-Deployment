import type { ExternalJob } from "@/lib/contracts";
import type { ExternalSourceId } from "@/lib/jobs/types";

/**
 * One job site, read through its Apify actor (PARALLEL_PLAN.md DEN-6). Adding another site later means adding
 * one file in `sources/` and one line in `registry.ts`.
 *
 * Mappers must never keep personal data about people who are not the user: LinkedIn's `poster*` (recruiter)
 * fields are dropped straight away and never stored.
 */
export type JobSource = {
  id: ExternalSourceId;
  /** Shown on cards and in "didn't answer" messages, e.g. "dev.bg". */
  name: string;
  /**
   * Set when the source stays OFF until the team agrees: the name of an env var that must be "1" before
   * searches or link imports use it (see `isSourceEnabled` in registry.ts). Used for jobs.bg: its actor gets past the
   * site's bot protection, which `execution.md` §4 forbids separately from the scraping decision (Q0).
   */
  optIn?: string;
  /** Apify actor, "user/name". */
  actor: string;
  /** Does this link belong to the site? Takes the parsed URL; match the host exactly or as a subdomain, never by substring. */
  matches(url: URL): boolean;
  /** Actor input for a keyword search, asking for at most `maxResults` ads. */
  searchInput(keyword: string, maxResults: number): Record<string, unknown>;
  /** Actor input for ONE job link, or null when this actor can't open a single link (then the user pastes the text). */
  urlInput(url: string): Record<string, unknown> | null;
  /** One dataset item -> ExternalJob, or null when it is unusable (no title or no link on the site's own host). */
  toExternalJob(item: unknown, fetchedAt?: Date): ExternalJob | null;
};
