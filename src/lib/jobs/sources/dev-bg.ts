import type { JobSource } from "@/lib/jobs/source";
import { canonicalUrl, checkedSiteUrl, hostMatches, searchArgs } from "@/lib/jobs/map-helpers";
import { buildExternalJob, fieldSpec } from "@/lib/jobs/map-job";

/**
 * dev.bg through `unfenced-group/devbg-scraper` (PARALLEL_PLAN.md DEN-6).
 *
 * Field names come from the actor's public page (read on 2026-11-28), NOT from a run of ours: the mapper tries
 * these names first and then plausible alternatives, and treats everything unknown as empty.
 *   jobId (number), title, url, companyName (only with fetchDetails), companyUrl, datePosted, description (the page
 *   calls it text; HTML tags are stripped if it comes as HTML), descriptionMarkdown, locations[], techStack[],
 *   seniority, workMode.
 * dev.bg ads have no salaries. `techStack` gives the requirements without an AI call.
 */
const matches = (url: URL): boolean => hostMatches(url.hostname, "dev.bg");

/**
 * One dev.bg job ad: `/company/jobads/<slug>/`. `/company/<slug>/` is a company profile, and the home page, listing
 * pages and `/?s=...` searches are not ads, so none of them is ever handed to the actor as "the job for your link"
 * (the actor's `startUrls` take any page of the site and would scrape the first ad of it).
 * THIS PATH SHAPE IS NOT CONFIRMED BY A REAL RUN OR A REAL AD PAGE (it is the shape the synthetic fixtures use): if the Day 0 run shows another
 * shape, change this one pattern. Until then an unknown shape only costs the user one extra step (paste the text).
 */
const AD_PATH = /^\/company\/jobads\/[^/]+\/?$/;
export const isDevBgAdPath = (url: URL): boolean => AD_PATH.test(url.pathname);

const SPEC = fieldSpec({
  id: ["jobId"],
  title: ["title"],
  company: ["companyName"],
  city: ["locations"],
  workMode: ["workMode"],
  url: ["url"],
  postedAt: ["datePosted"],
  // The actor's own markdown first (it converts the page properly); `description` is plain text per the actor page, and any tags that arrive are stripped.
  description: ["descriptionMarkdown", "description"],
  techStack: ["techStack"],
});

export const devBg: JobSource = {
  id: "dev.bg",
  name: "dev.bg",
  actor: "unfenced-group/devbg-scraper",
  matches,

  /**
   * `seniority` and `workMode` are left out, like `location`: the actor's input schema (checked live on 2026-11-28)
   * gives them no default, and they are enums, so "" is rejected with HTTP 400 and the run never starts. Left out,
   * they don't filter anything. `fetchDetails: true` is a documented
   * input and is the only way to get `companyName` (see the page), so it is sent although the plan's list of search
   * inputs does not name it.
   * An empty `searchQuery` returns ALL listings: the caller must refuse an empty keyword (see isSearchableKeyword).
   */
  searchInput(keyword, maxResults) {
    const args = searchArgs(keyword, maxResults);
    return { searchQuery: args.keyword, maxResults: args.maxResults, fetchDetails: true };
  },

  /**
   * One ad link, and ONLY an ad link (see AD_PATH): any other page of the site gives null and the user pastes the
   * text instead. The actor's `startUrls` also take listing pages and ignore the search filters, and `maxResults`
   * defaults to 100, so `maxResults: 1` stays as a second guard (a documented input; that startUrls honours it is not
   * verified). The item shape `[{ url }]` is the one the page shows.
   * The link is sent with the trailing slash dev.bg ads have: the caller may hand it over without one (its canonical
   * form drops the slash) and dev.bg answers a slash-less path with a redirect, which the actor may not follow.
   */
  urlInput(url) {
    const checked = checkedSiteUrl(url, matches);
    if (!checked || !isDevBgAdPath(checked)) return null;
    const ad = new URL(canonicalUrl(checked));
    if (!ad.pathname.endsWith("/")) ad.pathname += "/";
    return { startUrls: [{ url: ad.href }], maxResults: 1, fetchDetails: true };
  },

  toExternalJob: (item) => buildExternalJob({ id: "dev.bg", matches }, item, SPEC),
};
