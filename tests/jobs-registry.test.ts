import { describe, expect, it } from "vitest";
import { JOB_SOURCES, activeSources, isSourceEnabled, sourceForUrl, sourceIds } from "@/lib/jobs/registry";

describe("job source registry", () => {
  it("lists the five sites once each", () => {
    expect(sourceIds().sort()).toEqual(["dev_bg", "jobs_bg", "jobtiger_bg", "linkedin_jobs", "zaplata_bg"]);
    expect(new Set(JOB_SOURCES.map((s) => s.actor)).size).toBe(5);
  });

  it("picks the site from the link's host, exactly or as a subdomain", () => {
    expect(sourceForUrl("https://dev.bg/company/jobads/x/")?.id).toBe("dev_bg");
    expect(sourceForUrl("https://www.jobs.bg/job/123")?.id).toBe("jobs_bg");
    expect(sourceForUrl("https://www.linkedin.com/jobs/view/123/")?.id).toBe("linkedin_jobs");
  });

  it("refuses look-alike hosts, other protocols and junk", () => {
    expect(sourceForUrl("https://evildev.bg/x")).toBeNull();
    expect(sourceForUrl("https://dev.bg.evil.com/x")).toBeNull();
    expect(sourceForUrl("https://evil.com/?u=https://dev.bg/x")).toBeNull();
    expect(sourceForUrl("http://dev.bg/x")).toBeNull();
    expect(sourceForUrl("javascript:alert(1)")).toBeNull();
    expect(sourceForUrl("not a link")).toBeNull();
  });

  it("keeps jobs.bg off until the team opts in", () => {
    const jobsBg = JOB_SOURCES.find((x) => x.id === "jobs_bg")!;
    expect(jobsBg.optIn).toBe("ENABLE_JOBS_BG");
    expect(isSourceEnabled(jobsBg, {})).toBe(false);
    expect(isSourceEnabled(jobsBg, { ENABLE_JOBS_BG: "1" })).toBe(true);
    expect(activeSources({}).map((x) => x.id)).not.toContain("jobs_bg");
    expect(activeSources({ ENABLE_JOBS_BG: "1" }).map((x) => x.id)).toContain("jobs_bg");
    expect(activeSources({}).length).toBe(4);
  });
});
