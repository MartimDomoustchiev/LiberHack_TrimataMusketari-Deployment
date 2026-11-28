import { describe, expect, it } from "vitest";
import { groundedJobs } from "@/lib/jobs/research";
import { startSearch } from "@/lib/jobs/search";
import { makeRunDeps, fakeSites } from "@/lib/jobs/fakes";

const url = "https://dev.bg/company/jobads/example-junior-frontend-developer/";
const job = {
  title: "Junior Frontend Developer", company: "Example", city: "Sofia", url,
  postedAt: "2026-11-27", description: "React and TypeScript", techStack: ["React"], salaryText: "",
};
const now = new Date("2026-11-28T12:00:00Z");

describe("grounded job offers", () => {
  it("keeps a real dev.bg job supported by a search result", () => {
    expect(groundedJobs({ jobs: [job] }, [url], now)).toMatchObject([{ title: job.title, source: "dev.bg" }]);
  });
  it("drops invented URLs, expired offers and job-category pages", () => {
    expect(groundedJobs({ jobs: [job] }, [], now)).toEqual([]);
    expect(groundedJobs({ jobs: [{ ...job, postedAt: "2025-01-01" }] }, [url], now)).toEqual([]);
    const category = "https://dev.bg/company/jobs/front-end-development/";
    expect(groundedJobs({ jobs: [{ ...job, url: category }] }, [category], now)).toEqual([]);
  });
  it("finishes a search without starting or polling a scraper", async () => {
    const { deps, apify } = makeRunDeps([fakeSites().dev], { now: now.toISOString() });
    deps.research = {
      configured: () => true, takeQuota: async () => true,
      find: async () => groundedJobs({ jobs: [job] }, [url], now),
    };
    const result = await startSearch(deps, { userId: "user-1", keyword: "frontend developer" });
    expect(result).toMatchObject({ ok: true, runs: [{ status: "done" }] });
    expect(apify.started).toHaveLength(0);
  });
});
