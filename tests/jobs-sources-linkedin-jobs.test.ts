import { describe, expect, it } from "vitest";
import type { ExternalJob } from "@/lib/compat/contracts-shim";
import { linkedinJobViewUrl, linkedinJobs } from "@/lib/jobs/sources/linkedin-jobs";
import fixture from "./fixtures/v3/jobs-linkedin_jobs.json";

const job = (o: Partial<ExternalJob> & Pick<ExternalJob, "sourceJobId" | "url" | "title">): ExternalJob => ({
  source: "linkedin_jobs",
  company: null,
  city: null,
  salaryText: null,
  postedAt: null,
  description: null,
  techStack: [],
  ...o,
});

const FAKE_PERSONAL_DATA = [
  "Ivan Test",
  "Maria Test",
  "ivan-test",
  "maria-test",
  "Talent Acquisition",
  "media.example.com",
  "poster",
  "recruiter",
];

describe("LinkedIn Jobs source", () => {
  it("maps the fixture to ExternalJob and drops the three bad items (DEN-6 done-when)", () => {
    const mapped = fixture.items.map((item) => linkedinJobs.toExternalJob(item));
    expect(mapped).toEqual([
      job({
        sourceJobId: "4000000001",
        url: "https://www.linkedin.com/jobs/view/4000000001/", // slug and tracking parameters are gone
        title: "Junior Developer",
        company: "Example Ltd",
        city: "Sofia", // "Sofia, Sofia City, Bulgaria": the first part
        salaryText: "2000 - 3000 EUR",
        postedAt: "2026-11-03T00:00:00.000Z",
        description: "We build software.\n\nYou need JavaScript and Git.",
      }),
      job({
        sourceJobId: "4000000002", // derived from the link's number
        url: "https://www.linkedin.com/jobs/view/4000000002/", // bg.linkedin.com -> the canonical form
        title: "Data Analyst Intern",
        company: "Sample Soft Ltd",
        city: "Bulgaria",
        salaryText: "1500 - 2000 EUR per month", // LinkedIn's own string wins
        postedAt: "2026-11-05T08:00:00.000Z",
        description: "Analyse data with SQL.\n\n- SQL\n- Excel", // from descriptionHtml
      }),
      job({ sourceJobId: "4000000003", url: "https://www.linkedin.com/jobs/view/4000000003/", title: "Support Specialist" }),
      null, // link on www.linkedin.com.evil.example
      null, // only an applyUrl (an employer site): never used as the link
      null, // no title
    ]);
  });

  it("drops every poster / recruiter field: none of that data is in the result (rule 8)", () => {
    const withPoster = fixture.items.filter((i) => "posterFullName" in i);
    expect(withPoster.length).toBeGreaterThanOrEqual(3);
    const out = withPoster.map((i) => linkedinJobs.toExternalJob(i)).filter(Boolean);
    expect(out.length).toBe(2);
    const text = JSON.stringify(out);
    for (const needle of FAKE_PERSONAL_DATA) expect(text.toLowerCase(), needle).not.toContain(needle.toLowerCase());
    for (const j of out) {
      expect(Object.keys(j!).sort()).toEqual(
        ["city", "company", "description", "postedAt", "salaryText", "source", "sourceJobId", "techStack", "title", "url"].sort(),
      );
    }
  });

  it("never even READS a poster, recruiter, hiring, apply or enrichment field", () => {
    const touched: string[] = [];
    const spy = (target: Record<string, unknown>) =>
      new Proxy(target, {
        get(t, key, r) {
          touched.push(String(key));
          return Reflect.get(t, key, r);
        },
        has(t, key) {
          touched.push(String(key));
          return Reflect.has(t, key);
        },
        getOwnPropertyDescriptor(t, key) {
          touched.push(String(key));
          return Reflect.getOwnPropertyDescriptor(t, key);
        },
        ownKeys(t) {
          touched.push("<ownKeys>");
          return Reflect.ownKeys(t);
        },
      });
    for (const item of fixture.items) linkedinJobs.toExternalJob(spy(item as Record<string, unknown>));
    expect(touched.length).toBeGreaterThan(10); // the spy really saw the reads
    expect(touched.filter((k) => /poster|recruiter|hiring|apply|enrich|company(Url|Website)/i.test(k))).toEqual([]);
    expect(touched).not.toContain("<ownKeys>"); // the item is never iterated or spread
  });

  it("uses the documented search input, and never asks for company enrichment (recruiter data, billed extra)", () => {
    expect(linkedinJobs.searchInput("junior developer", 20)).toEqual({
      titles: ["junior developer"],
      locations: ["Bulgaria"],
      rows: 20,
    });
    expect(JSON.stringify(linkedinJobs.searchInput("x", 20))).not.toMatch(/enrich/i);
  });

  it("clamps the keyword and the result count (0 rows would mean 'all')", () => {
    expect(linkedinJobs.searchInput("  front\u0000end​ ", 0)).toEqual({ titles: ["frontend"], locations: ["Bulgaria"], rows: 1 });
    expect(linkedinJobs.searchInput("a".repeat(500), 5000)).toEqual({ titles: ["a".repeat(80)], locations: ["Bulgaria"], rows: 50 });
  });

  it("opens one job link in its canonical form, capped to one row", () => {
    const want = { startUrls: [{ url: "https://www.linkedin.com/jobs/view/4000000001/" }], maxRowsPerUrl: 1 };
    expect(linkedinJobs.urlInput("https://www.linkedin.com/jobs/view/4000000001/")).toEqual(want);
    expect(linkedinJobs.urlInput("https://linkedin.com/jobs/view/4000000001")).toEqual(want);
    expect(linkedinJobs.urlInput("https://bg.linkedin.com/jobs/view/junior-developer-at-example-ltd-4000000001/?trackingId=a%3D%3D&refId=b#x")).toEqual(want);
    expect(linkedinJobs.urlInput("https://www.linkedin.com/comm/jobs/view/4000000001/?trk=email")).toEqual(want);
    // what the address bar shows next to a list of jobs
    expect(linkedinJobs.urlInput("https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4000000001")).toEqual(want);
    expect(linkedinJobs.urlInput("https://www.linkedin.com/jobs/search/?keywords=dev&currentJobId=4000000001&geoId=1")).toEqual(want);
  });

  it("refuses everything that is not one job: profiles, companies, feeds, other paths, other hosts", () => {
    for (const bad of [
      "https://www.linkedin.com/in/ivan-test-0000/",
      "https://www.linkedin.com/in/ivan-test-0000/?currentJobId=4000000001",
      "https://www.linkedin.com/company/example-ltd/",
      "https://www.linkedin.com/feed/",
      "https://www.linkedin.com/jobs/",
      "https://www.linkedin.com/jobs/search/?keywords=developer",
      "https://www.linkedin.com/jobs/view/",
      "https://www.linkedin.com/jobs/view/abc/",
      "https://www.linkedin.com/jobs/view/123/",
      "https://www.linkedin.com/jobs/search/?currentJobId=abc",
      "https://www.linkedin.com/learning/jobs/view/4000000001/",
      "https://www.linkedin.com/jobs/view/4000000001/extra/",
      "http://www.linkedin.com/jobs/view/4000000001/",
      "https://lnkd.in/abc",
      "https://www.linkedin.com.evil.example/jobs/view/4000000001/",
      "https://evil-linkedin.com/jobs/view/4000000001/",
      "https://linkedin.com.evil.com/jobs/view/4000000001/",
      "https://evil.com/?u=https://www.linkedin.com/jobs/view/4000000001/",
      "https://www.linkedin.com@evil.com/jobs/view/4000000001/",
      "https://user:pw@www.linkedin.com/jobs/view/4000000001/",
      "https://www.linkedin.com:8443/jobs/view/4000000001/",
      "",
      "not a link",
    ]) {
      expect(linkedinJobs.urlInput(bad), bad).toBeNull();
    }
  });

  it("drops an item whose link is not ONE job: a profile, a company, a feed, a search or an apply page is not an ad", () => {
    for (const link of [
      "https://www.linkedin.com/in/some-person-123",
      "https://www.linkedin.com/in/some-person-123/?currentJobId=4000000001",
      "https://www.linkedin.com/company/example-ltd",
      "https://www.linkedin.com/feed/",
      "https://www.linkedin.com/jobs/",
      "https://www.linkedin.com/jobs/search/?keywords=dev",
      "https://www.linkedin.com/jobs/view/4000000012/apply",
      "https://www.linkedin.com/jobs/view/4000000012/apply/",
      "https://www.linkedin.com/learning/jobs/view/4000000001/",
    ]) {
      for (const key of ["jobUrl", "url", "link"]) {
        expect(linkedinJobs.toExternalJob({ title: "Dev", [key]: link }), `${key}: ${link}`).toBeNull();
      }
    }
    // and the same ad cannot get a second url through its apply page
    expect(linkedinJobs.toExternalJob({ title: "Dev", jobUrl: "https://www.linkedin.com/jobs/view/4000000012/" })?.url).toBe(
      "https://www.linkedin.com/jobs/view/4000000012/",
    );
  });

  it("keeps a job found through currentJobId in its canonical form", () => {
    const out = linkedinJobs.toExternalJob({ title: "Dev", jobUrl: "https://www.linkedin.com/jobs/search/?keywords=dev&currentJobId=4000000013" });
    expect(out?.url).toBe("https://www.linkedin.com/jobs/view/4000000013/");
    expect(out?.sourceJobId).toBe("4000000013");
  });

  it("matches linkedin.com, www and two-letter country sites only, never a look-alike", () => {
    const m = (host: string) => linkedinJobs.matches(new URL(`https://${host}/x`));
    for (const host of ["linkedin.com", "www.linkedin.com", "bg.linkedin.com", "uk.linkedin.com"]) expect(m(host), host).toBe(true);
    for (const host of [
      "evil-linkedin.com",
      "evillinkedin.com",
      "xlinkedin.com",
      "linkedin.com.evil.com",
      "www.linkedin.com.evil.com",
      "bg.linkedin.com.evil.com",
      "linkedin.comx",
      "evil.linkedin.com",
      "a.b.linkedin.com",
      "linkedin.co",
      "lnkd.in",
    ]) {
      expect(m(host), host).toBe(false);
    }
  });

  it("linkedinJobViewUrl gives the canonical link or null", () => {
    const f = (s: string) => linkedinJobViewUrl(new URL(s));
    expect(f("https://www.linkedin.com/jobs/view/senior-dev-at-example-4000000009?x=1")).toBe("https://www.linkedin.com/jobs/view/4000000009/");
    expect(f("https://www.linkedin.com/jobs/view/4000000009")).toBe("https://www.linkedin.com/jobs/view/4000000009/");
    expect(f("https://www.linkedin.com/jobs/")).toBeNull();
    expect(f("https://www.linkedin.com/in/x")).toBeNull();
  });

  it("never uses `applyUrl` as the link, but keeps the LinkedIn link when both are there", () => {
    const both = linkedinJobs.toExternalJob({
      title: "A",
      jobUrl: "https://www.linkedin.com/jobs/view/4000000010/",
      applyUrl: "https://careers.example.com/apply",
    });
    expect(both?.url).toBe("https://www.linkedin.com/jobs/view/4000000010/");
    expect(JSON.stringify(both)).not.toContain("careers.example.com");
    expect(linkedinJobs.toExternalJob({ title: "A", applyUrl: "https://www.linkedin.com/jobs/view/4000000010/" })).toBeNull();
    expect(linkedinJobs.toExternalJob({ title: "A", jobUrl: "https://careers.example.com/apply", applyUrl: "https://www.linkedin.com/jobs/view/4000000010/" })).toBeNull();
  });

  it("takes the id from the item first, else from the link", () => {
    expect(linkedinJobs.toExternalJob({ id: 4000000011, title: "A", jobUrl: "https://www.linkedin.com/jobs/view/4000000012/" })?.sourceJobId).toBe("4000000011");
    expect(linkedinJobs.toExternalJob({ title: "A", jobUrl: "https://www.linkedin.com/jobs/view/4000000012/" })?.sourceJobId).toBe("4000000012");
  });
});
