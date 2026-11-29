import type { JobSource } from "@/lib/jobs/source";
import { checkedSiteUrl, searchArgs } from "@/lib/jobs/map-helpers";
import { buildExternalJob, fieldSpec } from "@/lib/jobs/map-job";

/**
 * LinkedIn Jobs through `bebity/linkedin-jobs-scraper` (PARALLEL_PLAN.md DEN-6).
 *
 * Field names come from the actor's public page (read on 2026-11-28), NOT from a run of ours: the mapper tries
 * these names first and then plausible alternatives, and treats everything unknown as empty.
 *   id, title, companyName, location ("City, Region, Country"), description, descriptionHtml, salary (a string),
 *   salaryMin, salaryMax, salaryCurrency, salaryPeriod, publishedAt, jobUrl.
 *
 * PERSONAL DATA: the actor also returns the recruiter / poster (`posterFullName`, `posterProfileUrl`,
 * `posterHeadline`, `posterPhoto`). They are dropped immediately and never stored: `ExternalJob` has no place for
 * them and the mapper only reads the fields named here, one by one, so it never touches a `poster*` field.
 * Never set `enrichCompany` in an input: it adds recruiter data and is billed separately.
 * `applyUrl` often points to the employer's own site and is never read. `postedTime` is relative to the run
 * and is used only when the absolute posting date is missing.
 */

/** LinkedIn's own hosts: linkedin.com, www.linkedin.com and country sites such as bg.linkedin.com. Never a substring match. */
const matches = (url: URL): boolean => {
  const h = url.hostname;
  return h === "linkedin.com" || h === "www.linkedin.com" || /^[a-z]{2}\.linkedin\.com$/.test(h);
};

const JOB_VIEW_PATH = /^\/(?:comm\/)?jobs\/view\/(?:[^/]*-)?(\d{5,20})\/?$/;
const JOBS_SECTION_PATH = /^\/(?:comm\/)?jobs\//;

/**
 * The canonical link of one LinkedIn job, `https://www.linkedin.com/jobs/view/<id>/`, or null when this link is not
 * about one job. Accepts `/jobs/view/<id>` (also with a title slug before the id, and with tracking parameters) and a
 * `/jobs/...` page that carries `currentJobId=<id>` (what the browser address bar shows next to a job list).
 * Profiles, company pages, feeds and everything else give null, so the jobs actor can never be pointed at them. The
 * item mapper (`toExternalJob`) uses the same function and DROPS an item whose link gives null, so a profile or
 * company link in an actor item is never kept as an "ad" either.
 */
export function linkedinJobViewUrl(url: URL): string | null {
  const view = JOB_VIEW_PATH.exec(url.pathname);
  if (view) return `https://www.linkedin.com/jobs/view/${view[1]}/`;
  if (JOBS_SECTION_PATH.test(url.pathname)) {
    const current = url.searchParams.get("currentJobId");
    if (current && /^\d{5,20}$/.test(current)) return `https://www.linkedin.com/jobs/view/${current}/`;
  }
  return null;
}

const SPEC = fieldSpec({
  id: ["id"],
  title: ["title"],
  company: ["companyName"],
  city: ["location"],
  cityFirstPart: true,
  workMode: ["workType"],
  relativeDate: ["postedTime", "publishedAt"],
  url: ["jobUrl"],
  postedAt: ["publishedAt"],
  description: ["description", "descriptionHtml"],
  salaryText: ["salary"],
  salaryMin: ["salaryMin"],
  salaryMax: ["salaryMax"],
  salaryCurrency: ["salaryCurrency"],
  salaryPeriod: ["salaryPeriod"],
  canonicalUrl: linkedinJobViewUrl,
  // Called with the canonical /jobs/view/<id>/ link, so the id is the number at the end.
  idFromUrl: (url) => JOB_VIEW_PATH.exec(url.pathname)?.[1] ?? null,
});

export const linkedinJobs: JobSource = {
  id: "linkedin.com",
  name: "LinkedIn",
  actor: "bebity/linkedin-jobs-scraper",
  matches,

  /**
   * `rows` is the number of results per search (0 would mean "all", which `searchArgs` never returns). An empty
   * title is not safe to run: the caller must refuse an empty keyword (see isSearchableKeyword).
   */
  searchInput(keyword, maxResults) {
    const args = searchArgs(keyword, maxResults);
    return { titles: [args.keyword], locations: ["Bulgaria"], rows: args.maxResults };
  },

  /**
   * One job link: only `/jobs/view/<id>` or a `/jobs/...` page with `currentJobId`, passed on in the canonical form.
   * `maxRowsPerUrl: 1` caps the run. The page does not say whether `startUrls` items are `{ url }` objects or plain
   * strings; the object form is the usual Apify one (and what the other actors show), not verified for this actor.
   */
  urlInput(url) {
    const checked = checkedSiteUrl(url, matches);
    if (!checked) return null;
    const canonical = linkedinJobViewUrl(checked);
    if (!canonical) return null;
    return { startUrls: [{ url: canonical }], maxRowsPerUrl: 1 };
  },

  toExternalJob: (item, fetchedAt) => buildExternalJob({ id: "linkedin.com", matches }, item, SPEC, fetchedAt),
};
