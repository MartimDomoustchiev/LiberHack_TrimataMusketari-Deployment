import { describe, expect, it } from "vitest";
import { normalizeSkill, type ExternalJob, type SkillKey } from "@/lib/contracts";
import { toExternalCard, toListingCard, type JobCardData } from "@/lib/jobs/cards";
import { canonicalJobUrl, jobToRow, mapItems, patchToRow, rowToJob, rowToRun, runToRow, sanitizeExternalJob, uniqueByUrl } from "@/lib/jobs/external";
import { fakeSource } from "@/lib/jobs/fakes";
import { inferLevel } from "@/lib/jobs/level";
import { dedupeKey, mergeAndRank } from "@/lib/jobs/merge";
import type { ExternalJobRow } from "@/lib/jobs/types";
import { extractFirstHttpsUrl, isUuid, safeHttpsUrl } from "@/lib/jobs/urls";

const dev = fakeSource({ id: "dev.bg", name: "dev.bg", host: "dev.bg" });
const tiger = fakeSource({ id: "jobtiger.bg", name: "jobtiger.bg", host: "jobtiger.bg" });

function card(over: Partial<JobCardData> & { key: string }): JobCardData {
  return {
    origin: "external",
    id: over.key,
    source: "dev.bg",
    siteName: "dev.bg",
    title: "Junior Developer",
    company: "Example Ltd",
    city: "Sofia",
    salaryText: null,
    postedAt: null,
    href: `/jobs/${over.key}`,
    originalUrl: `https://dev.bg/${over.key}`,
    percent: null,
    alsoOn: [],
    ...over,
  };
}

const jobRow = (over: Partial<ExternalJobRow> = {}): ExternalJobRow => ({
  id: "00000000-0000-4000-8000-0000000000aa",
  source: "dev.bg",
  sourceJobId: "x1",
  url: "https://dev.bg/jobs/x1",
  title: "Junior React Developer",
  company: "Example Ltd",
  city: "Sofia",
  salaryText: null,
  postedAt: null,
  description: "A long private description that must never reach a card.",
  techStack: ["React", "TypeScript"],
  fetchedAt: "2026-11-28T10:00:00.000Z",
  jobProfileId: null,
  ...over,
});

describe("canonicalJobUrl", () => {
  it("keeps https links and strips fragments, tracking parameters and trailing slashes", () => {
    expect(canonicalJobUrl("https://dev.bg/company/jobads/x/")).toBe("https://dev.bg/company/jobads/x");
    expect(canonicalJobUrl("https://www.linkedin.com/jobs/view/123/?refId=abc&trackingId=zzz&utm_source=x#top")).toBe("https://www.linkedin.com/jobs/view/123");
    expect(canonicalJobUrl("https://jobs.example.bg/view?id=7&utm_campaign=a")).toBe("https://jobs.example.bg/view?id=7");
    expect(canonicalJobUrl("  https://dev.bg/x  ")).toBe("https://dev.bg/x");
  });

  it("refuses everything that is not a plain https link", () => {
    for (const bad of [
      "http://dev.bg/x",
      "javascript:alert(1)",
      "data:text/html,hi",
      "ftp://dev.bg/x",
      "//dev.bg/x",
      "https://user:pass@dev.bg/x",
      "https://dev.bg:8443/x",
      "not a link",
      "",
      `https://dev.bg/${"a".repeat(2100)}`,
    ]) {
      expect(canonicalJobUrl(bad)).toBeNull();
    }
    expect(canonicalJobUrl(null)).toBeNull();
    expect(canonicalJobUrl(42)).toBeNull();
  });

  it("makes the same ad's links equal", () => {
    expect(canonicalJobUrl("https://dev.bg/x/?utm_source=a")).toBe(canonicalJobUrl("https://dev.bg/x#y"));
  });
});

describe("sanitizeExternalJob", () => {
  const base = { source: "dev.bg", sourceJobId: "7", url: "https://dev.bg/jobs/7", title: "Junior Developer", company: "Example Ltd", city: "Sofia", salaryText: null, postedAt: null, description: null, techStack: [] };

  it("rebuilds the ad from known fields only: recruiter (poster*) and unknown keys never get through", () => {
    const leaky = { ...base, posterName: "Ivan Test", posterProfileUrl: "https://linkedin.com/in/ivan-test", posterTitle: "Recruiter", extra: { a: 1 } };
    const clean = sanitizeExternalJob(leaky, dev)!;
    expect(clean).not.toBeNull();
    expect(Object.keys(clean).sort()).toEqual(["city", "company", "description", "postedAt", "salaryText", "source", "sourceJobId", "techStack", "title", "url"]);
    expect(JSON.stringify(clean)).not.toContain("Ivan");
    expect(JSON.stringify(clean)).not.toContain("Recruiter");
  });

  it("drops ads from another source, without a title, or without a usable link", () => {
    expect(sanitizeExternalJob({ ...base, source: "jobtiger.bg" }, dev)).toBeNull();
    expect(sanitizeExternalJob({ ...base, title: "   " }, dev)).toBeNull();
    expect(sanitizeExternalJob({ ...base, url: "http://dev.bg/jobs/7" }, dev)).toBeNull();
    expect(sanitizeExternalJob({ ...base, url: "javascript:alert(1)" }, dev)).toBeNull();
    expect(sanitizeExternalJob(null, dev)).toBeNull();
    expect(sanitizeExternalJob("text", dev)).toBeNull();
  });

  it("drops a link that is not on the site's own host (the 'original post' link must lead where the card says)", () => {
    expect(sanitizeExternalJob({ ...base, url: "https://evil.example.com/jobs/7" }, dev)).toBeNull();
    expect(sanitizeExternalJob({ ...base, url: "https://dev.bg.evil.com/jobs/7" }, dev)).toBeNull();
    expect(sanitizeExternalJob({ ...base, url: "https://www.dev.bg/jobs/7" }, dev)?.url).toBe("https://www.dev.bg/jobs/7");
  });

  it("caps every text, keeps real dates only, and cleans the tech stack", () => {
    const clean = sanitizeExternalJob(
      {
        ...base,
        title: "T".repeat(500),
        company: "C".repeat(500),
        description: "D".repeat(50_000),
        postedAt: "2 days ago",
        techStack: ["React", "react", "  ", "x".repeat(200), ...Array.from({ length: 60 }, (_, i) => `skill${i}`), 7 as unknown as string],
      },
      dev,
    )!;
    expect(clean.title.length).toBe(200);
    expect(clean.company!.length).toBe(120);
    expect(clean.description!.length).toBe(20_000);
    expect(clean.postedAt).toBeNull(); // "2 days ago" would also break a timestamp column
    expect(clean.techStack.length).toBe(30);
    expect(clean.techStack.filter((s) => s.toLowerCase() === "react")).toHaveLength(1);
    expect(clean.techStack.every((s) => s.length <= 40)).toBe(true);
    expect(sanitizeExternalJob({ ...base, postedAt: "2026-11-20" }, dev)?.postedAt).toBe("2026-11-20T00:00:00.000Z");
  });

  it("uses the link as the source id when the mapper gave none", () => {
    expect(sanitizeExternalJob({ ...base, sourceJobId: "" }, dev)?.sourceJobId).toBe("https://dev.bg/jobs/7");
  });
});

describe("mapItems", () => {
  it("skips items the mapper refuses or throws on, de-duplicates by link and caps the count", () => {
    const throwing = { ...dev, toExternalJob: (item: unknown) => { if ((item as { boom?: boolean }).boom) throw new Error("boom"); return dev.toExternalJob(item); } };
    const items = [
      { title: "A", url: "https://dev.bg/a" },
      { boom: true },
      { title: "A again", url: "https://dev.bg/a/?utm_source=x" },
      { title: "no link" },
      null,
      { title: "B", url: "https://dev.bg/b" },
      { title: "C", url: "https://dev.bg/c" },
    ];
    expect(mapItems(throwing, items, 10).map((j) => j.title)).toEqual(["A", "B", "C"]);
    const many = ["A", "B", "C", "D"].map((t) => ({ title: t, url: `https://dev.bg/${t}` }));
    expect(mapItems(throwing, many, 2).map((j) => j.title)).toEqual(["A", "B"]);
    // items far beyond the cap are never even looked at
    expect(mapItems(throwing, [...Array.from({ length: 10 }, () => null), { title: "late", url: "https://dev.bg/late" }], 2)).toEqual([]);
  });
});

describe("database rows", () => {
  const job: ExternalJob = { source: "dev.bg", sourceJobId: "7", url: "https://dev.bg/jobs/7", title: "T", company: null, city: null, salaryText: null, postedAt: null, description: null, techStack: ["React"] };

  it("builds the upsert payload from known columns and leaves job_profile_id out (a re-fetch must not wipe it)", () => {
    const row = jobToRow({ ...job, posterName: "Ivan Test" } as ExternalJob, "2026-11-28T10:00:00.000Z");
    expect(Object.keys(row).sort()).toEqual(["availability", "city", "company", "description", "fetched_at", "posted_at", "salary_text", "source", "source_job_id", "tech_stack", "title", "url"]);
    expect(row).not.toHaveProperty("job_profile_id");
    expect(JSON.stringify(row)).not.toContain("Ivan");
  });

  it("drops duplicate links from one batch (Postgres refuses to change one row twice in a statement)", () => {
    expect(uniqueByUrl([job, { ...job, title: "second" }, { ...job, url: "https://dev.bg/jobs/8" }]).map((j) => j.title)).toEqual(["T", "T"]);
    expect(uniqueByUrl([job, { ...job, title: "second" }])).toHaveLength(1);
  });

  it("reads rows tolerantly: null columns become null or empty, unusable rows become null", () => {
    expect(rowToJob({ id: "i", source: "dev.bg", url: "https://dev.bg/x", title: "T", tech_stack: null, company: null })).toMatchObject({ id: "i", techStack: [], company: null, jobProfileId: null });
    expect(rowToJob({ id: "i", source: "dev.bg", url: "https://dev.bg/x" })).toBeNull(); // no title
    expect(rowToJob(null)).toBeNull();
    expect(rowToRun({ id: "r", user_id: "u", source: "dev.bg", status: "running", started_at: "2026-11-28T10:00:00Z", result_ids: null })).toMatchObject({ resultIds: [], keyword: null, url: null, apifyRunId: null });
    expect(rowToRun({ id: "r", user_id: "u", source: "dev.bg", status: "weird", started_at: "x" })).toBeNull();
  });

  it("writes runs and patches with the column names of PARALLEL_PLAN.md section 3", () => {
    const row = runToRow({ userId: "u", source: "dev.bg", keyword: "k", url: null, apifyRunId: null, status: "running", resultIds: [], error: null, startedAt: "t", finishedAt: null });
    expect(Object.keys(row).sort()).toEqual(["apify_run_id", "error", "finished_at", "keyword", "result_ids", "source", "started_at", "status", "url", "user_id"]);
    expect(patchToRow({ status: "done", resultIds: ["a"], finishedAt: "t" })).toEqual({ status: "done", result_ids: ["a"], finished_at: "t" });
    expect(patchToRow({})).toEqual({});
  });
});

describe("links and ids", () => {
  it("accepts only uuids", () => {
    expect(isUuid("00000000-0000-4000-8000-000000000001")).toBe(true);
    for (const bad of ["", "abc", "../../x", "00000000-0000-4000-8000-00000000000g", null, undefined, 5, "1; drop table"]) expect(isUuid(bad)).toBe(false);
  });

  it("safeHttpsUrl refuses credentials, odd ports and other schemes", () => {
    expect(safeHttpsUrl("https://dev.bg/x")).toBe("https://dev.bg/x");
    expect(safeHttpsUrl("http://dev.bg/x")).toBeNull();
    expect(safeHttpsUrl("https://a:b@dev.bg/")).toBeNull();
    expect(safeHttpsUrl("https://dev.bg:444/")).toBeNull();
  });

  it("finds the first https link in shared text and strips trailing punctuation", () => {
    expect(extractFirstHttpsUrl("Виж тази обява: https://dev.bg/company/jobads/x/. Страхотна е!")).toBe("https://dev.bg/company/jobads/x/");
    expect(extractFirstHttpsUrl("(https://dev.bg/x)")).toBe("https://dev.bg/x");
    expect(extractFirstHttpsUrl("https://dev.bg/a https://dev.bg/b")).toBe("https://dev.bg/a");
  });

  it("never picks up http:, javascript: or a link hidden inside another link", () => {
    expect(extractFirstHttpsUrl("http://dev.bg/x")).toBeNull();
    expect(extractFirstHttpsUrl("javascript:alert(1)")).toBeNull();
    // a https link inside script text is still just a plain https link: nothing of the script comes with it
    expect(extractFirstHttpsUrl("javascript:alert('https://dev.bg/x')")).toBe("https://dev.bg/x");
    expect(extractFirstHttpsUrl("http://evil.example/https://dev.bg/x")).toBeNull();
    expect(extractFirstHttpsUrl("see javascript:alert(1) then https://dev.bg/ok")).toBe("https://dev.bg/ok");
    expect(extractFirstHttpsUrl("")).toBeNull();
    expect(extractFirstHttpsUrl(undefined)).toBeNull();
    expect(extractFirstHttpsUrl(`${"x ".repeat(5000)} https://dev.bg/late`)).toBeNull(); // beyond the cap it is never looked at
  });
});

describe("inferLevel", () => {
  it("reads the level from Bulgarian and English titles, and defaults to junior", () => {
    expect(inferLevel("Senior Backend Engineer")).toBe("senior");
    expect(inferLevel("Старши разработчик")).toBe("senior");
    expect(inferLevel("Junior QA")).toBe("junior");
    expect(inferLevel("Стажант маркетинг")).toBe("intern");
    expect(inferLevel("Software Intern")).toBe("intern");
    expect(inferLevel("Mid-level designer")).toBe("mid");
    expect(inferLevel("Frontend Developer")).toBe("junior");
    expect(inferLevel("Internal tools developer")).toBe("junior"); // "internal" is not "intern"
  });
});

describe("cards", () => {
  const levels = new Map<SkillKey, number>([[normalizeSkill("react"), 70], [normalizeSkill("typescript"), 10]]);

  it("builds a card with no description and never anything but https for the original link", () => {
    const c = toExternalCard(jobRow(), levels, "dev.bg");
    expect(JSON.stringify(c)).not.toContain("private description");
    expect(Object.keys(c)).not.toContain("description");
    expect(c.href).toBe("/jobs/00000000-0000-4000-8000-0000000000aa");
    expect(c.originalUrl).toBe("https://dev.bg/jobs/x1");
    expect(toExternalCard(jobRow({ url: "javascript:alert(1)" }), levels, "dev.bg").originalUrl).toBeNull();
    expect(toExternalCard(jobRow({ url: "http://dev.bg/x" }), levels, "dev.bg").originalUrl).toBeNull();
  });

  it("computes the percentage from the tech stack with the compatibility engine, and shows none without one", () => {
    const withStack = toExternalCard(jobRow(), levels, "dev.bg");
    expect(withStack.percent).not.toBeNull();
    expect(withStack.percent).toBeGreaterThan(0);
    expect(withStack.percent).toBeLessThan(100); // react met, typescript not
    expect(toExternalCard(jobRow({ techStack: [] }), levels, "dev.bg").percent).toBeNull(); // no requirements: no bar, not 0%
    // more evidence -> a higher percentage
    const better = new Map(levels).set(normalizeSkill("typescript"), 90);
    expect(toExternalCard(jobRow(), better, "dev.bg").percent).toBe(100);
  });

  it("shortens long scraped text for display", () => {
    const c = toExternalCard(jobRow({ title: "T".repeat(400), company: "C".repeat(400) }), levels, "dev.bg");
    expect(c.title.length).toBeLessThanOrEqual(160);
    expect(c.company!.length).toBeLessThanOrEqual(100);
  });

  it("builds a card for our own listing that links to our own page and has no original link", () => {
    const c = toListingCard(
      { id: "L1", title: "Intern", company: "Pixel", city: "Sofia", kind: "internship", paid: true, pay_text: "500 лв.", skills: ["React"], created_at: "2026-11-27T10:00:00Z" },
      levels,
      "OneForAll",
    );
    expect(c).toMatchObject({ origin: "listing", source: "listing", href: "/internships/L1", originalUrl: null, salaryText: "500 лв.", siteName: "OneForAll" });
    expect(c.percent).toBe(100);
  });
});

describe("dedupeKey", () => {
  it("ignores case, punctuation, company forms and gender tags", () => {
    expect(dedupeKey("Junior Developer (m/f/d)", "Example Ltd.")).toBe(dedupeKey("junior   developer", "EXAMPLE"));
    expect(dedupeKey("Junior разработчик", "Пример ООД")).toBe(dedupeKey("Junior Разработчик", "Пример"));
  });

  it("has no key without a company, and keeps different bracketed words apart", () => {
    expect(dedupeKey("Junior Developer", null)).toBeNull();
    expect(dedupeKey("Developer (Python)", "Example")).not.toBe(dedupeKey("Developer (Java)", "Example"));
  });
});

describe("mergeAndRank", () => {
  const order = ["listing", "dev.bg", "jobtiger.bg"];

  it("sorts by compatibility, highest first, with cards that have no percentage last", () => {
    const merged = mergeAndRank(
      [
        card({ key: "a", title: "A", company: "X", percent: 40 }),
        card({ key: "b", title: "B", company: "Y", percent: null }),
        card({ key: "c", title: "C", company: "Z", percent: 90 }),
        card({ key: "d", title: "D", company: "W", percent: 0 }),
      ],
      order,
    );
    expect(merged.map((m) => m.key)).toEqual(["c", "a", "d", "b"]);
  });

  it("breaks ties by newest post, then by site order", () => {
    const merged = mergeAndRank(
      [
        card({ key: "old", title: "Old", company: "A", percent: 50, postedAt: "2026-11-01T00:00:00Z" }),
        card({ key: "new", title: "New", company: "B", percent: 50, postedAt: "2026-11-20T00:00:00Z" }),
        card({ key: "tiger", title: "Tiger", company: "C", percent: 50, source: "jobtiger.bg", siteName: "jobtiger.bg", postedAt: null }),
        card({ key: "dev", title: "Dev", company: "D", percent: 50, source: "dev.bg", postedAt: null }),
      ],
      order,
    );
    expect(merged.map((m) => m.key)).toEqual(["new", "old", "dev", "tiger"]);
  });

  it("de-duplicates the same ad found by link, and names the other site", () => {
    const merged = mergeAndRank(
      [
        card({ key: "1", originalUrl: "https://dev.bg/jobs/1?utm_source=x", title: "One", company: "A" }),
        card({ key: "2", source: "jobtiger.bg", siteName: "jobtiger.bg", originalUrl: "https://dev.bg/jobs/1/", title: "Other title", company: "B" }),
      ],
      order,
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].alsoOn).toEqual(["jobtiger.bg"]);
  });

  it("de-duplicates the same ad on two sites by normalised title and company, keeping the more complete copy", () => {
    const merged = mergeAndRank(
      [
        card({ key: "dev", title: "Junior Developer", company: "Example Ltd", percent: null, originalUrl: "https://dev.bg/jobs/1" }),
        card({
          key: "tiger",
          source: "jobtiger.bg",
          siteName: "jobtiger.bg",
          title: "JUNIOR DEVELOPER (m/f/d)",
          company: "Example",
          percent: 64,
          salaryText: "3000 лв.",
          originalUrl: "https://jobtiger.bg/jobs/55",
        }),
      ],
      order,
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].key).toBe("tiger");
    expect(merged[0].percent).toBe(64);
    expect(merged[0].alsoOn).toEqual(["dev.bg"]);
  });

  it("keeps different jobs apart, and ads with no company are only matched by link", () => {
    const merged = mergeAndRank(
      [
        card({ key: "1", title: "Junior Developer", company: null, originalUrl: "https://dev.bg/1" }),
        card({ key: "2", source: "jobtiger.bg", title: "Junior Developer", company: null, originalUrl: "https://jobtiger.bg/2" }),
        card({ key: "3", title: "Senior Developer", company: "Example Ltd", originalUrl: "https://dev.bg/3" }),
      ],
      order,
    );
    expect(merged).toHaveLength(3);
  });

  it("prefers our own listing over an outside copy of the same ad", () => {
    const merged = mergeAndRank(
      [
        card({ key: "ext", title: "Intern", company: "Pixel", percent: 80, salaryText: "x", originalUrl: "https://dev.bg/9" }),
        card({ key: "own", origin: "listing", source: "listing", siteName: "OneForAll", title: "Intern", company: "Pixel", originalUrl: null, href: "/internships/own" }),
      ],
      order,
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].key).toBe("own");
    expect(merged[0].alsoOn).toEqual(["dev.bg"]);
  });

  it("gives the same list whichever site answered first, and does not change its input", () => {
    const a = card({ key: "a", title: "Junior Developer", company: "Example", percent: 70 });
    const b = card({ key: "b", source: "jobtiger.bg", siteName: "jobtiger.bg", title: "Junior Developer", company: "Example", percent: 70, originalUrl: "https://jobtiger.bg/b" });
    const c = card({ key: "c", title: "Designer", company: "Other", percent: 55 });
    const input = [a, b, c];
    const first = mergeAndRank(input, order);
    const second = mergeAndRank([c, b, a], order);
    expect(second).toEqual(first);
    expect(input.map((x) => x.key)).toEqual(["a", "b", "c"]);
    expect(a.alsoOn).toEqual([]);
  });

  it("returns an empty list for no cards", () => {
    expect(mergeAndRank([])).toEqual([]);
  });
});

describe("fake sources used by the tests", () => {
  it("map items like a sloppy mapper: the recruiter fields come through the mapper but not through sanitizing", () => {
    const mapped = tiger.toExternalJob({ title: "T", url: "https://jobtiger.bg/x", posterName: "Ivan Test" }) as unknown as Record<string, unknown>;
    expect(mapped.posterName).toBe("Ivan Test");
    expect(mapItems(tiger, [{ title: "T", url: "https://jobtiger.bg/x", posterName: "Ivan Test" }], 5)[0]).not.toHaveProperty("posterName");
  });
});
