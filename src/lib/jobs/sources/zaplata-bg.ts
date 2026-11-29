import type { JobSource } from "@/lib/jobs/source";
import { hostMatches, searchArgs } from "@/lib/jobs/map-helpers";
import { buildExternalJob, fieldSpec } from "@/lib/jobs/map-job";

/**
 * zaplata.bg through `unfenced-group/zaplata-bg-scraper` (PARALLEL_PLAN.md DEN-6).
 *
 * Field names come from the actor's public page (read on 2026-11-28), NOT from a run of ours: the mapper tries
 * these names first and then plausible alternatives, and treats everything unknown as empty.
 *   title, company, location, publishDate ("2026-07-01"), url, scrapedAt (never read: it is when the actor ran, not
 *   when the ad was posted). The page documents no id and no description; what `fetchDetails: true` adds is unknown,
 *   so the usual description names are tried. With no id, the id comes from the link (".../job/<number>").
 * zaplata.bg's terms forbid reproducing its content: ads are only shown to the signed-in user who asked and
 * always link to the original (PARALLEL_PLAN.md §8 and §9).
 */
const matches = (url: URL): boolean => hostMatches(url.hostname, "zaplata.bg");

export const isZaplataAdPath = (url: URL): boolean => /\/job\/\d+\/?$/.test(url.pathname);

const SPEC = fieldSpec({
  title: ["title"],
  company: ["company"],
  city: ["location"],
  workMode: ["workMode"],
  url: ["url"],
  postedAt: ["publishDate"],
});

export const zaplataBg: JobSource = {
  id: "zaplata.bg",
  name: "zaplata.bg",
  actor: "unfenced-group/zaplata-bg-scraper",
  matches,

  /**
   * `maxDaysOld: 30` keeps to recent ads (the project deletes ads after 30 days anyway; the plan names the input but
   * not a value) and `skipReposts: true` is the plan's choice. `fetchDetails` is NOT sent: the actor's page documents
   * no output field that it adds, so it would be one extra request per ad (cost, run time, more scraping of a site
   * whose terms forbid reproducing its content) with no known benefit. PARALLEL_PLAN.md says to check on Day 0 what
   * `fetchDetails: true` adds; if it brings a description, add it here (one line) and the mapper already reads the
   * usual description names. An empty `searchQuery` is not safe to run (the actor's default is "developer"): the
   * caller must refuse an empty keyword (see isSearchableKeyword).
   */
  searchInput(keyword, maxResults) {
    const args = searchArgs(keyword, maxResults);
    return { searchQuery: args.keyword, maxDaysOld: 30, maxResults: args.maxResults, skipReposts: true };
  },

  /**
   * null on purpose: the actor has a `startUrls` input, but its page only talks about search/listing links
   * ("Filter by startUrls") and nothing says a single ad link works. Until the Day 0 run shows it does, the user
   * pastes the ad's text instead ("Постави текста на обявата"). Turning it on later is a one-line change here.
   */
  urlInput: () => null,

  toExternalJob: (item) => buildExternalJob({ id: "zaplata.bg", matches }, item, SPEC),
};
