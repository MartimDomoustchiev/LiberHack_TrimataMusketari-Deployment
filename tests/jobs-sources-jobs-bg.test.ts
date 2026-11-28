import { describe, expect, it } from "vitest";
import type { ExternalJob } from "@/lib/compat/contracts-shim";
import { JOB_SOURCES, activeSources, isSourceEnabled } from "@/lib/jobs/registry";
import { jobsBg } from "@/lib/jobs/sources/jobs-bg";
import fixture from "./fixtures/v3/jobs-jobs_bg.json";

const job = (o: Partial<ExternalJob> & Pick<ExternalJob, "sourceJobId" | "url" | "title">): ExternalJob => ({
  source: "jobs_bg",
  company: null,
  city: null,
  salaryText: null,
  postedAt: null,
  description: null,
  techStack: [],
  ...o,
});

describe("jobs.bg source", () => {
  it("maps the fixture to ExternalJob and drops the two bad items (DEN-6 done-when)", () => {
    const mapped = fixture.items.map((item) => jobsBg.toExternalJob(item));
    expect(mapped).toEqual([
      job({
        sourceJobId: "9000001",
        url: "https://www.jobs.bg/job/9000001",
        title: "Junior Software Developer",
        company: "Example Ltd",
        city: "София",
        salaryText: "3000 - 4000 BGN", // jobs.bg gives one string
        postedAt: "2026-11-05T00:00:00.000Z",
        // the requirements text is appended to the description; CRLF became one line break
        description: "Търсим млад разработчик.\nРаботиш с екип от пет души.\n\nПознания по JavaScript и SQL.",
      }),
      job({
        sourceJobId: "9000002", // a number in the item
        url: "https://www.jobs.bg/job/9000002", // utm_source dropped
        title: "Системен администратор",
        company: "Пример ЕООД",
        city: "Варна",
        postedAt: "2026-11-05T00:00:00.000Z", // "05.11.2026", day first
        description: "Поддръжка на сървъри.\n\nLinux\nМрежи\nLinux", // requirements as a list
      }),
      job({ sourceJobId: "job/9000003", url: "https://www.jobs.bg/job/9000003", title: "Sample Soft Ltd: Data Analyst" }),
      null, // link on www.jobs.bg.evil.example
      null, // no title
    ]);
  });

  it("stays OFF until the team opts in, and says why (do not remove or weaken)", () => {
    expect(jobsBg.optIn).toBe("ENABLE_JOBS_BG");
    const registered = JOB_SOURCES.find((s) => s.id === "jobs_bg");
    expect(registered).toBe(jobsBg);
    expect(isSourceEnabled(jobsBg, {})).toBe(false);
    expect(isSourceEnabled(jobsBg, { ENABLE_JOBS_BG: "0" })).toBe(false);
    expect(isSourceEnabled(jobsBg, { ENABLE_JOBS_BG: "true" })).toBe(false);
    expect(isSourceEnabled(jobsBg, { ENABLE_JOBS_BG: "1" })).toBe(true);
    expect(activeSources({}).map((s) => s.id)).not.toContain("jobs_bg");
  });

  it("uses the documented search input", () => {
    expect(jobsBg.searchInput("junior developer", 20)).toEqual({
      searchQuery: "junior developer",
      language: "bg",
      maxResults: 20,
      includeDetails: true,
    });
  });

  it("clamps the keyword and the result count", () => {
    const input = jobsBg.searchInput("\u0000\u0007  sql  \n", 9999);
    expect(input).toMatchObject({ searchQuery: "sql", maxResults: 50 });
    expect(jobsBg.searchInput("sql", -3).maxResults).toBe(1);
  });

  it("cannot open a single link: the user pastes the text instead", () => {
    expect(jobsBg.urlInput("https://www.jobs.bg/job/9000001")).toBeNull();
    expect(jobsBg.urlInput("https://jobs.bg/job/1")).toBeNull();
    expect(jobsBg.urlInput("")).toBeNull();
  });

  it("matches jobs.bg and its subdomains, never a look-alike", () => {
    const m = (host: string) => jobsBg.matches(new URL(`https://${host}/x`));
    expect(m("jobs.bg")).toBe(true);
    expect(m("www.jobs.bg")).toBe(true);
    for (const host of ["evil-jobs.bg", "jobs.bg.evil.com", "myjobs.bg", "jobs.bgx", "dev.bg"]) expect(m(host), host).toBe(false);
  });

  it("does not repeat requirements the description already contains", () => {
    const out = jobsBg.toExternalJob({
      jobTitle: "Dev",
      url: "https://www.jobs.bg/job/1",
      jobDescription: "Описание.\nПознания по SQL.",
      requirements: "Познания по SQL.",
    });
    expect(out?.description).toBe("Описание.\nПознания по SQL.");
  });
});
