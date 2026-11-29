import { describe, expect, it, vi } from "vitest";
import { groundedJobs } from "@/lib/jobs/research";
import { startSearch } from "@/lib/jobs/search";
import { makeRunDeps, fakeSites } from "@/lib/jobs/fakes";

const url = "https://dev.bg/company/jobads/example-junior-frontend-developer/";
const activeEvidence = "Apply now for this vacancy";
const text = `Junior Frontend Developer. ${activeEvidence}.`;
const pages = [{ url, text }];
const job = {
  title: "Junior Frontend Developer", company: "Example", city: "Sofia", url,
  status: "active" as const, activeEvidence, validThrough: "", workMode: "",
  postedAt: "2026-11-27", description: "React and TypeScript", techStack: ["React"], salaryText: "",
};
const now = new Date("2026-11-28T12:00:00Z");

describe("grounded job offers", () => {
  it("keeps a real dev.bg job with application evidence on its fetched page", () => {
    expect(groundedJobs({ jobs: [job] }, [url], now, pages)).toMatchObject([{ title: job.title, source: "dev.bg" }]);
  });
  it("drops invented URLs, expired offers and job-category pages", () => {
    expect(groundedJobs({ jobs: [job] }, [], now, pages)).toEqual([]);
    expect(groundedJobs({ jobs: [{ ...job, postedAt: "2025-01-01" }] }, [url], now, pages)).toEqual([]);
    const category = "https://dev.bg/company/jobs/front-end-development/";
    expect(groundedJobs({ jobs: [{ ...job, url: category }] }, [category], now, [{ url: category, text }])).toEqual([]);
  });
  it("requires the exact current page and drops closure or expiration evidence", () => {
    expect(groundedJobs({ jobs: [job] }, [url], now, [])).toEqual([]);
    expect(groundedJobs({ jobs: [{ ...job, activeEvidence: "A made-up application prompt" }] }, [url], now, pages)).toEqual([]);
    expect(groundedJobs({ jobs: [{ ...job, status: "closed" }] }, [url], now, pages)).toEqual([]);
    expect(groundedJobs({ jobs: [{ ...job, validThrough: "2026-11-27" }] }, [url], now, pages)).toEqual([]);
    expect(groundedJobs({ jobs: [job] }, [url], now, [{ url, text: text + " No longer accepting applications." }])).toEqual([]);
  });
  it("finishes a search without starting or polling a scraper", async () => {
    const { deps, apify } = makeRunDeps([fakeSites().dev], { now: now.toISOString() });
    deps.research = {
      configured: () => true, takeQuota: async () => true,
      find: async () => groundedJobs({ jobs: [job] }, [url], now, pages),
    };
    const result = await startSearch(deps, { userId: "user-1", keyword: "frontend developer" });
    expect(result).toMatchObject({ ok: true, runs: [{ status: "done" }] });
    expect(apify.started).toHaveLength(0);
  });
  it("uses one availability check before publishing research results", async () => {
    const { deps, store } = makeRunDeps([fakeSites().dev], { now: now.toISOString() });
    deps.research = {
      configured: () => true, takeQuota: async () => true,
      find: async () => groundedJobs({ jobs: [job] }, [url], now, pages),
    };
    const check = vi.fn(async () => new Set<string>());
    deps.checkActive = check;
    expect(await startSearch(deps, { userId: "user-1", keyword: "frontend developer" })).toMatchObject({ ok: true });
    expect(check).toHaveBeenCalledTimes(1);
    expect(store.jobs).toMatchObject([{ closed: true }]);
    expect(store.runs).toMatchObject([{ status: "done", resultIds: [] }]);
  });
});
