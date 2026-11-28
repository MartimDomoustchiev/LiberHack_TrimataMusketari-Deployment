import { describe, expect, it } from "vitest";
import type { ExternalJob } from "@/lib/contracts";
import { devBg, isDevBgAdPath } from "@/lib/jobs/sources/dev-bg";
import fixture from "./fixtures/v3/jobs-dev_bg.json";

const job = (o: Partial<ExternalJob> & Pick<ExternalJob, "sourceJobId" | "url" | "title">): ExternalJob => ({
  source: "dev.bg",
  company: null,
  city: null,
  salaryText: null,
  postedAt: null,
  description: null,
  techStack: [],
  ...o,
});

describe("dev.bg source", () => {
  it("maps the fixture to ExternalJob and drops the two bad items (DEN-6 done-when)", () => {
    const mapped = fixture.items.map((item) => devBg.toExternalJob(item));
    expect(mapped).toEqual([
      job({
        sourceJobId: "9000001",
        url: "https://dev.bg/company/jobads/example-ltd-junior-react-developer/",
        title: "Junior React Developer",
        company: "Example Ltd",
        city: "София",
        postedAt: "2026-11-02T00:00:00.000Z",
        // the actor's markdown is preferred over the HTML description
        description: "We build web apps with React.\n\nYou will work with:\n- React\n- TypeScript",
        techStack: ["React", "TypeScript", "Git"],
      }),
      job({
        // no id of its own: derived from the link's path; tracking parameters and the fragment are gone
        sourceJobId: "company/jobads/test-studio-ltd-qa-engineer",
        url: "https://www.dev.bg/company/jobads/test-studio-ltd-qa-engineer/",
        title: "QA Engineer & Tester",
        city: "Пловдив",
        postedAt: "2026-11-04T07:30:00.000Z",
        description: "Test web apps.\n\n- Selenium\n- Cypress",
        techStack: ["Selenium", "Cypress", "Jira"],
      }),
      job({
        sourceJobId: "company/jobads/sample-soft-ltd-backend-developer",
        url: "https://dev.bg/company/jobads/sample-soft-ltd-backend-developer/",
        title: "Sample Soft Ltd is hiring: Backend Developer",
      }),
      null, // link on dev.bg.evil.example
      null, // no title
    ]);
  });

  it("sends only valid inputs: the enum filters and the location are left out (\"\" makes Apify answer 400)", () => {
    expect(devBg.searchInput("junior developer", 20)).toEqual({
      searchQuery: "junior developer",
      maxResults: 20,
      fetchDetails: true,
    });
    for (const key of ["location", "seniority", "workMode"]) expect(devBg.searchInput("x", 20)).not.toHaveProperty(key);
  });

  it("clamps the keyword and the result count", () => {
    const input = devBg.searchInput(`  ${"a".repeat(200)}\u0000 `, 0);
    expect(input.searchQuery).toBe("a".repeat(80));
    expect(input.maxResults).toBe(1);
    expect(devBg.searchInput("x", 1000).maxResults).toBe(50);
  });

  it("opens a single ad link through startUrls, capped to one result", () => {
    expect(devBg.urlInput("https://www.dev.bg/company/jobads/x/?utm_source=a#b")).toEqual({
      startUrls: [{ url: "https://www.dev.bg/company/jobads/x/" }],
      maxResults: 1,
      fetchDetails: true,
    });
  });

  it("sends the ad link with the trailing slash dev.bg ads have, even when the caller stripped it", () => {
    // the jobs flow hands over a canonical link without the trailing slash
    expect(devBg.urlInput("https://dev.bg/company/jobads/example-ltd-junior")).toEqual({
      startUrls: [{ url: "https://dev.bg/company/jobads/example-ltd-junior/" }],
      maxResults: 1,
      fetchDetails: true,
    });
    expect(devBg.urlInput("https://dev.bg/company/jobads/example-ltd-junior/")).toEqual({
      startUrls: [{ url: "https://dev.bg/company/jobads/example-ltd-junior/" }],
      maxResults: 1,
      fetchDetails: true,
    });
  });

  it("refuses every dev.bg page that is not ONE ad: home, listings, company profiles, searches (paste the text instead)", () => {
    for (const notAnAd of [
      "https://dev.bg/",
      "https://dev.bg",
      "https://www.dev.bg/?s=react",
      "https://dev.bg/company/example-ltd/",
      "https://dev.bg/company/",
      "https://dev.bg/company/jobads/",
      "https://dev.bg/company/jobads",
      "https://dev.bg/company/jobads/example-ltd-junior/extra/",
      "https://dev.bg/company/jobads/?page=2",
      "https://dev.bg/jobs/",
      "https://dev.bg/blog/some-post/",
      "https://dev.bg/%2e%2e/company/example-ltd/",
    ]) {
      expect(devBg.urlInput(notAnAd), notAnAd).toBeNull();
    }
    expect(isDevBgAdPath(new URL("https://dev.bg/company/jobads/x/"))).toBe(true);
    expect(isDevBgAdPath(new URL("https://dev.bg/company/x/"))).toBe(false);
  });

  it("still maps ANY dev.bg item the actor returns: only the single-link input is strict about the ad path", () => {
    expect(devBg.toExternalJob({ title: "Dev", url: "https://dev.bg/some/other/shape/" })?.url).toBe("https://dev.bg/some/other/shape/");
  });

  it("refuses links that are not https on dev.bg", () => {
    for (const bad of [
      "http://dev.bg/company/jobads/x/",
      "https://dev.bg.evil.com/x",
      "https://evil-dev.bg/x",
      "https://evil.com/?u=https://dev.bg/x",
      "https://dev.bg@evil.com/x",
      "https://user:pw@dev.bg/x",
      "javascript:alert(1)",
      "",
      "not a link",
    ]) {
      expect(devBg.urlInput(bad), bad).toBeNull();
    }
    expect(devBg.urlInput(undefined as unknown as string)).toBeNull();
  });

  it("matches dev.bg and its subdomains, never a look-alike", () => {
    const m = (host: string) => devBg.matches(new URL(`https://${host}/x`));
    expect(m("dev.bg")).toBe(true);
    expect(m("www.dev.bg")).toBe(true);
    for (const host of ["evil-dev.bg", "evildev.bg", "dev.bg.evil.com", "dev.bgx", "notdev.bg", "dev.com", "jobs.bg"]) {
      expect(m(host), host).toBe(false);
    }
  });

  it("keeps the company empty when the actor gives none, and never reads a link from another field once `url` has a value", () => {
    const out = devBg.toExternalJob({ title: "Dev", url: "https://dev.bg/company/jobads/a/" });
    expect(out?.company).toBeNull();
    expect(devBg.toExternalJob({ title: "Dev", url: "https://evil.example/a", link: "https://dev.bg/company/jobads/a/" })).toBeNull();
  });

  it("uses the HTML description when it is all there is, and prefers `companyName`", () => {
    const out = devBg.toExternalJob({
      title: "Dev",
      url: "https://dev.bg/company/jobads/a/",
      companyName: "Example Ltd",
      company: "Other Ltd",
      description: "<p>One</p><p>Two &amp; three</p>",
    });
    expect(out?.company).toBe("Example Ltd");
    expect(out?.description).toBe("One\n\nTwo & three");
  });
});
