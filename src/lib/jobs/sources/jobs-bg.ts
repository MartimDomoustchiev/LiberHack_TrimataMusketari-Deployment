import type { JobSource } from "@/lib/jobs/source";
import { hostMatches, searchArgs } from "@/lib/jobs/map-helpers";
import { buildExternalJob, fieldSpec } from "@/lib/jobs/map-job";

/**
 * jobs.bg through `studio-amba/jobs-bg-scraper` (PARALLEL_PLAN.md DEN-6). The least reliable source: the actor page
 * shows about 50% of runs succeeding.
 *
 * Field names come from the actor's public page (read on 2026-11-28), NOT from a run of ours: the mapper tries
 * these names first and then plausible alternatives, and treats everything unknown as empty.
 *   jobTitle, company, companyUrl, location, salary (ONE string, e.g. "4000 - 7000 BGN"), jobType, category,
 *   postedDate, jobDescription and requirements (both full only with includeDetails), url, sourceId, scrapedAt.
 * The requirements text is appended to the description so the requirement extraction sees it.
 */
const matches = (url: URL): boolean => hostMatches(url.hostname, "jobs.bg");

const SPEC = fieldSpec({
  id: ["sourceId"],
  title: ["jobTitle"],
  company: ["company"],
  city: ["location"],
  url: ["url"],
  postedAt: ["postedDate"],
  description: ["jobDescription"],
  descriptionExtra: ["requirements"],
  salaryText: ["salary"],
});

export const jobsBg: JobSource = {
  id: "jobs.bg",
  name: "jobs.bg",
  /**
   * DO NOT REMOVE OR WEAKEN: this source stays OFF until the team agrees. The actor reaches jobs.bg through Bright
   * Data's Web Unlocker, which gets past the site's Cloudflare/DataDome bot check, and `execution.md` §4 forbids
   * bypassing bot protection. That is a separate rule from the scraping decision (Q0 in PARALLEL_PLAN.md §10).
   * `isSourceEnabled` / `activeSources` in registry.ts keep it out of searches and link imports until
   * ENABLE_JOBS_BG is "1".
   */
  optIn: "ENABLE_JOBS_BG",
  actor: "studio-amba/jobs-bg-scraper",
  matches,

  /**
   * `includeDetails: true` is what fills `jobDescription` and `requirements`. `language: "bg"` is the plan's choice
   * (the actor defaults to "en"). `location` and `category` are left out (all of Bulgaria, all categories).
   * An empty `searchQuery` falls back to "developer" inside the actor: the caller must refuse an empty keyword.
   */
  searchInput(keyword, maxResults) {
    const args = searchArgs(keyword, maxResults);
    return { searchQuery: args.keyword, language: "bg", maxResults: args.maxResults, includeDetails: true };
  },

  /**
   * null on purpose: the actor page lists no `startUrls` or `url` input, so a single jobs.bg ad cannot be opened
   * by link. The user pastes the ad's text instead ("Постави текста на обявата"). Re-check on the Day 0 run.
   */
  urlInput: () => null,

  toExternalJob: (item) => buildExternalJob({ id: "jobs.bg", matches }, item, SPEC),
};
