import type { JobSource } from "@/lib/jobs/source";
import { canonicalUrl, checkedSiteUrl, hostMatches, searchArgs } from "@/lib/jobs/map-helpers";
import { buildExternalJob, fieldSpec } from "@/lib/jobs/map-job";

/**
 * jobtiger.bg through `unfenced-group/jobtiger-bg-scraper` (PARALLEL_PLAN.md DEN-6).
 *
 * Field names come from the actor's public page (read on 2026-11-28), NOT from a run of ours: the mapper tries
 * these names first and then plausible alternatives, and treats everything unknown as empty.
 *   jobId, url, title, company, companyUrl, location, city, region, datePosted ("2026-07-02"), postedAt ("02.07.2026",
 *   day first), salaryMin, salaryMax, salaryCurrency, salaryPeriod ("monthly"), description (only with fetchDetails),
 *   descriptionMarkdown.
 * `datePosted` is tried before `postedAt`; both formats are understood (see parseIsoDate).
 */
const matches = (url: URL): boolean => hostMatches(url.hostname, "jobtiger.bg");

/**
 * One jobtiger.bg job ad: `/obiavi-za-rabota/<slug>-<id>` or `/obiavi-za-rabota/<slug>-<id>-<n>`, where the last part
 * of the slug is the ad's number. The home page, listing pages (`/obiavi-za-rabota/it?page=2`), company pages and
 * searches do not have this shape, so none of them is handed to the actor as "the job for your link" (its `startUrls`
 * are "direct job detail URLs" and would scrape whatever page they get).
 * THIS PATH SHAPE IS NOT CONFIRMED BY A REAL RUN OR A REAL AD PAGE (it is the shape the synthetic fixtures use): if the Day 0 run shows another
 * shape, change this one pattern. Until then an unknown shape only costs the user one extra step (paste the text).
 */
const AD_PATH = /^\/obiavi-za-rabota\/[^/]+-\d{5,}(?:-\d{1,4})?\/?$/;
export const isJobtigerAdPath = (url: URL): boolean => AD_PATH.test(url.pathname);

const SPEC = fieldSpec({
  id: ["jobId"],
  title: ["title"],
  company: ["company"],
  // `city` ONLY: `location` and `region` on this site are a region such as "Other Bulgarian" and must never be shown as the city.
  city: ["city"],
  exact: ["city"],
  url: ["url"],
  postedAt: ["datePosted", "postedAt"],
  description: ["descriptionMarkdown", "description"],
  salaryMin: ["salaryMin"],
  salaryMax: ["salaryMax"],
  salaryCurrency: ["salaryCurrency"],
  salaryPeriod: ["salaryPeriod"],
});

export const jobtigerBg: JobSource = {
  id: "jobtiger_bg",
  name: "jobtiger.bg",
  actor: "unfenced-group/jobtiger-bg-scraper",
  matches,

  /**
   * `fetchDetails: true` is what fills `description` (a documented input; the plan's table lists it for `description`,
   * so it is sent although the plan's search inputs name only `searchQuery` and `maxResults`: without it no ad has a
   * description). `region`, `worktimes` and `joblevels` are left out.
   * An empty `searchQuery` is not safe to run (the actor's default is "developer"): the caller must refuse an
   * empty keyword (see isSearchableKeyword).
   */
  searchInput(keyword, maxResults) {
    const args = searchArgs(keyword, maxResults);
    return { searchQuery: args.keyword, maxResults: args.maxResults, fetchDetails: true };
  },

  /**
   * One ad link, and ONLY an ad link (see isJobtigerAdPath): any other page of the site gives null and the user
   * pastes the text instead (`startUrls` = "direct job detail URLs"; the item shape `[{ url }]` is the one the page
   * shows). `fetchDetails: true` because without it there is no description, and `maxResults: 1` as a second guard
   * against a 100-ad run (the default). Both are documented inputs; that startUrls honours them is not verified.
   */
  urlInput(url) {
    const checked = checkedSiteUrl(url, matches);
    if (!checked || !isJobtigerAdPath(checked)) return null;
    return { startUrls: [{ url: canonicalUrl(checked) }], maxResults: 1, fetchDetails: true };
  },

  toExternalJob: (item) => buildExternalJob({ id: "jobtiger_bg", matches }, item, SPEC),
};
