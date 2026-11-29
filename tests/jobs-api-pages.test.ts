import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeSkill, type Compat } from "@/lib/contracts";
import { careerBg, careerEn } from "@/lib/i18n/career";
import { fakeSites, makeJobsWorld } from "@/lib/jobs/fakes";
import { advanceRun } from "@/lib/jobs/runs";
import { startLinkImport } from "@/lib/jobs/link-import";
import type { JobCardData } from "@/lib/jobs/cards";

/**
 * The three pages and their cards. The pages are called as functions with everything outside them mocked (sign-in, the
 * database world, the page components), so this checks what each page decides: the flag and sign-in guard comes first,
 * ads are private to the person who asked, and every page says "noindex". The cards and detail bodies are rendered to
 * HTML to check the rules about scraped text: it is escaped, links are https only and open safely in a new tab.
 */

const h = vi.hoisted(() => ({ guard: null as unknown as () => Promise<unknown>, world: null as unknown, lang: "bg" as "bg" | "en" }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    const err = new Error("NEXT_HTTP_ERROR_FALLBACK;404");
    err.name = "NotFound";
    throw err;
  },
}));
vi.mock("@/lib/career/guard", () => ({ requireV3Page: () => h.guard(), v3Disabled: () => false }));
vi.mock("@/lib/career/t", async () => {
  const { careerBg, careerEn } = await import("@/lib/i18n/career");
  return { getCareerT: async () => ({ lang: h.lang, t: {}, c: h.lang === "bg" ? careerBg : careerEn }) };
});
vi.mock("@/lib/jobs/server", () => ({ pageDeps: () => (h.world as { page: unknown }).page }));
// the interactive parts are not what is tested here
vi.mock("@/components/career/job-link-form", () => ({ JobLinkForm: () => null }));
vi.mock("@/components/career/job-search", () => ({ JobSearch: () => null }));
vi.mock("@/components/job-view-tracker", () => ({ JobViewTracker: () => null }));
vi.mock("@/components/job-save", () => ({ JobSaveForm: () => null }));
vi.mock("@/components/what-to-learn", () => ({ WhatToLearnPanel: () => null }));
vi.mock("@/lib/jobs/history", () => ({ jobFlags: async () => ({ starred: false, report: null }) }));
vi.mock("@/app/actions/career-jobs", () => ({ educateForJob: async () => undefined }));

const jobsPage = await import("@/app/jobs/page");
const jobPage = await import("@/app/jobs/[id]/page");
const pastedPage = await import("@/app/jobs/pasted/[id]/page");
const { JobCard } = await import("@/components/career/job-card");
const { ExternalJobDetail, PastedJobDetail } = await import("@/components/career/job-detail");

const sites = fakeSites();
const USER = "user-aaaa";
type World = ReturnType<typeof makeJobsWorld>;
let w: World;

beforeEach(() => {
  h.lang = "bg";
  h.guard = async () => ({ supabase: {}, user: { id: USER }, profile: {} });
  w = makeJobsWorld([sites.dev, sites.tiger, sites.linkedin], { env: {} });
  h.world = w;
});

const html = (element: unknown) => renderToStaticMarkup(element as ReactElement);
const notFound = (run: () => Promise<unknown>) => run().then(() => false, (err: Error) => err.name === "NotFound");

/** A job the signed-in user has in one of their own runs. */
async function ownJob(description = "We build things with React.") {
  w.apify.plans.set(sites.dev.actor, { items: [{ id: "r1", title: "Junior React Developer", url: "https://dev.bg/company/example/jobads/junior-react", company: "Example Ltd", city: "Sofia", stack: ["React"], description }] });
  const started = await startLinkImport(w.deps, { userId: USER, rawLink: "https://dev.bg/company/example/jobads/junior-react" });
  if (!started.ok || started.kind !== "polling") throw new Error("expected a run");
  const polled = await advanceRun(w.deps, { runId: started.runId, userId: USER });
  if (!polled.ok) throw new Error("expected the run to finish");
  return polled.jobs[0].id;
}

describe("every page says noindex (ads are private to the person who asked)", () => {
  it("/jobs, /jobs/[id] and /jobs/pasted/[id] are not indexed and not followed, in both languages", async () => {
    for (const lang of ["bg", "en"] as const) {
      h.lang = lang;
      for (const page of [jobsPage, jobPage, pastedPage]) {
        const meta = await page.generateMetadata();
        expect(meta.robots).toEqual({ index: false, follow: false });
        expect(meta.title).toBe((lang === "bg" ? careerBg : careerEn).jobs.pageTitle);
      }
    }
  });

  it("the title of an ad is never put in the metadata", async () => {
    const meta = await jobPage.generateMetadata();
    expect(JSON.stringify(meta)).not.toContain("Junior React");
  });
});

describe("the flag and the sign-in come first", () => {
  it("a page without the flag or a session is refused before anything else is read", async () => {
    h.guard = async () => {
      const err = new Error("NEXT_HTTP_ERROR_FALLBACK;404");
      err.name = "NotFound";
      throw err;
    };
    const load = vi.spyOn(w.store, "userCanSeeJob");
    expect(await notFound(() => jobsPage.default({ searchParams: Promise.resolve({}) }))).toBe(true);
    expect(await notFound(() => jobPage.default({ params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000001" }) }))).toBe(true);
    expect(await notFound(() => pastedPage.default({ params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000001" }) }))).toBe(true);
    expect(load).not.toHaveBeenCalled();
  });
});

describe("/jobs/[id]", () => {
  it("opens an ad that is in the person's own runs, with the bar and the button", async () => {
    const id = await ownJob();
    const markup = html(await jobPage.default({ params: Promise.resolve({ id }) }));
    expect(markup).toContain("Junior React Developer");
    expect(markup).toContain(careerBg.jobs.educateButton);
    expect(markup).toContain(careerBg.compat.bar.title);
    expect(markup).toContain(careerBg.jobs.detailDescription);
  });

  it("is a 404 for an ad that is only in someone else's runs, for a made-up id and for a malformed id", async () => {
    const id = await ownJob();
    h.guard = async () => ({ supabase: {}, user: { id: "user-bbbb" }, profile: {} });
    expect(await notFound(() => jobPage.default({ params: Promise.resolve({ id }) }))).toBe(true);
    h.guard = async () => ({ supabase: {}, user: { id: USER }, profile: {} });
    expect(await notFound(() => jobPage.default({ params: Promise.resolve({ id: "00000000-0000-4000-8000-0000000fffff" }) }))).toBe(true);
    expect(await notFound(() => jobPage.default({ params: Promise.resolve({ id: "pasted" }) }))).toBe(true);
  });

  it("shows a calm message, not a crash or a blank page, when the tables are not there yet", async () => {
    const id = await ownJob();
    w.store.notReady = true;
    const markup = html(await jobPage.default({ params: Promise.resolve({ id }) }));
    expect(markup).toContain(careerBg.common.notReady);
    expect(markup).toContain('role="status"');
  });
});

describe("/jobs/pasted/[id]", () => {
  it("is a 404 for an id that is not a job profile", async () => {
    expect(await notFound(() => pastedPage.default({ params: Promise.resolve({ id: "nope" }) }))).toBe(true);
    expect(await notFound(() => pastedPage.default({ params: Promise.resolve({ id: "00000000-0000-4000-8000-0000000fffff" }) }))).toBe(true);
  });

  it("shows a pasted job with its bar and no description", async () => {
    const saved = await w.page.saveJobProfile({
      source: "role",
      title: "Junior React Developer",
      company: null,
      city: null,
      url: "/pasted-job/abc",
      level: "junior",
      requirements: [{ skill: normalizeSkill("react"), label: "React", weight: 3, minLevel: 50 }],
    });
    const markup = html(await pastedPage.default({ params: Promise.resolve({ id: saved!.id }) }));
    expect(markup).toContain("Junior React Developer");
    expect(markup).toContain(careerBg.jobs.detailPasted);
    expect(markup).toContain(careerBg.jobs.educateButton);
    expect(markup).not.toContain("<details");
    // the identity key is not a link anybody can open
    expect(markup).not.toContain("/pasted-job/");
  });
});

// ------------------------------------------------------------------ scraped text and links

const card = (patch: Partial<JobCardData> = {}): JobCardData => ({
  key: "ext:1",
  origin: "external",
  id: "00000000-0000-4000-8000-000000000001",
  source: "dev.bg",
  siteName: "dev.bg",
  title: "Junior React Developer",
  company: "Example Ltd",
  city: "Sofia",
  salaryText: "3000 лв.",
  postedAt: "2026-11-20T10:00:00.000Z",
  href: "/jobs/00000000-0000-4000-8000-000000000001",
  originalUrl: "https://dev.bg/company/example/jobads/junior-react",
  percent: 82,
  alsoOn: [],
  ...patch,
});
const renderCard = (c: JobCardData, lang: "bg" | "en" = "bg") => html(createElement(JobCard, { card: c, labels: (lang === "bg" ? careerBg : careerEn).jobs, locale: lang === "bg" ? "bg-BG" : "en-GB" }));

describe("a result card", () => {
  it("names the site, shows company, city, pay and the match, and links to the original in a new tab", () => {
    const markup = renderCard(card({ alsoOn: ["LinkedIn"] }));
    expect(markup).toContain("dev.bg");
    expect(markup).toContain("Example Ltd · Sofia · 3000 лв.");
    expect(markup).toContain("82% съвпадение");
    expect(markup).toContain("Също в: LinkedIn");
    expect(markup).toMatch(/<a href="https:\/\/dev\.bg\/company\/example\/jobads\/junior-react" target="_blank" rel="noopener noreferrer"/);
    expect(markup).toContain('href="/jobs/00000000-0000-4000-8000-000000000001"');
  });

  it("shows no percentage when we can't tell, instead of 0%", () => {
    expect(renderCard(card({ percent: null }))).not.toContain("съвпадение");
  });

  it("never renders scraped text as HTML", () => {
    const markup = renderCard(card({ title: '<img src=x onerror="alert(1)">', company: "<script>alert(2)</script>", city: "<b>x</b>", salaryText: "<i>1</i>" }));
    expect(markup).not.toContain("<img");
    expect(markup).not.toContain("<script");
    expect(markup).not.toContain("<b>x");
    expect(markup).toContain("&lt;img");
    expect(markup).toContain("&lt;script&gt;");
  });

  it("opens only https links: http, javascript and data links, and credentials, are left out", () => {
    for (const bad of ["http://dev.bg/x", "javascript:alert(1)", "data:text/html,hi", "https://user:pw@dev.bg/x", "//dev.bg/x"]) {
      const markup = renderCard(card({ originalUrl: bad }));
      expect(markup).not.toContain('target="_blank"');
      expect(markup).not.toContain(bad.replace(/&/g, "&amp;"));
    }
  });

  it("our own listing links to our own page and has no external link", () => {
    const markup = renderCard(card({ origin: "listing", source: "listing", siteName: "OneForAll", href: "/internships/abc", originalUrl: null }));
    expect(markup).toContain('href="/internships/abc"');
    expect(markup).not.toContain('target="_blank"');
  });

  it("has an English twin", () => {
    expect(renderCard(card(), "en")).toContain("82% match");
  });
});

const compat: Compat = {
  percent: 64,
  strengths: [{ skill: normalizeSkill("react"), label: "React", level: 70 }],
  gaps: [{ skill: normalizeSkill("typescript"), label: "TypeScript", have: 0, need: 50, weight: 2 }],
};
const detailJob = { id: "00000000-0000-4000-8000-000000000001", source: "dev.bg" as const, siteName: "dev.bg", title: "Junior React Developer", company: "Example Ltd", city: "Sofia", salaryText: null, postedAt: null, url: "https://dev.bg/x", description: "We build things." };

describe("the job detail body", () => {
  it("shows the bar, the strengths and gaps, the original link and the Educate button", () => {
    const markup = html(createElement(ExternalJobDetail, { job: detailJob, compat, profileId: "p1", c: careerBg, locale: "bg-BG" }));
    expect(markup).toContain("64");
    expect(markup).toContain("React");
    expect(markup).toContain("TypeScript");
    expect(markup).toContain(careerBg.jobs.educateButton);
    expect(markup).toMatch(/href="https:\/\/dev\.bg\/x" target="_blank" rel="noopener noreferrer"/);
  });

  it("keeps the description behind 'details', escaped, with a note that only the person can see it", () => {
    const markup = html(createElement(ExternalJobDetail, { job: { ...detailJob, description: "<script>alert(1)</script> Needs React" }, compat, profileId: "p1", c: careerEn, locale: "en-GB" }));
    expect(markup).toContain("<details");
    expect(markup).toContain("&lt;script&gt;");
    expect(markup).not.toContain("<script>alert");
    expect(markup).toContain(careerEn.jobs.detailDescriptionNote);
  });

  it("shows no bar (and says why) when the requirements are unknown, and no link for a bad url", () => {
    const markup = html(createElement(ExternalJobDetail, { job: { ...detailJob, url: "http://dev.bg/x" }, compat: null, profileId: null, c: careerBg, locale: "bg-BG" }));
    expect(markup).toContain(careerBg.jobs.detailNoBar);
    expect(markup).not.toContain('target="_blank"');
    // without a saved profile there is nothing to build a path from: the button is disabled and says so
    expect(markup).toContain("disabled");
    expect(markup).toContain(careerBg.jobs.educateNoProfile);
  });

  it("a pasted job has no description and no original link", () => {
    const markup = html(createElement(PastedJobDetail, { profile: { id: "p1", title: "Marketing intern", company: null, city: null }, url: null, compat, c: careerEn }));
    expect(markup).toContain("Marketing intern");
    expect(markup).not.toContain("<details");
    expect(markup).not.toContain('target="_blank"');
  });
});
