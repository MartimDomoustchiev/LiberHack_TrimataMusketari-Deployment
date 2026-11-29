import { describe, expect, it } from "vitest";
import type { ExternalSourceId } from "@/lib/jobs/types";
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH, MAX_KEYWORD_LENGTH } from "@/lib/jobs/map-helpers";
import { mapDataset } from "@/lib/jobs/map-job";
import { JOB_SOURCES, sourceForUrl } from "@/lib/jobs/registry";
import type { JobSource } from "@/lib/jobs/source";
import devFixture from "./fixtures/v3/jobs-dev_bg.json";
import jobsFixture from "./fixtures/v3/jobs-jobs_bg.json";
import tigerFixture from "./fixtures/v3/jobs-jobtiger_bg.json";
import zaplataFixture from "./fixtures/v3/jobs-zaplata_bg.json";
import linkedinFixture from "./fixtures/v3/jobs-linkedin_jobs.json";

// The same checks for all five sources: "no mapper can produce a link outside its own site" (DEN-6 done-when)
// and "no mapper throws on garbage".

const FIXTURES: Record<ExternalSourceId, { _comment: string; items: unknown[] }> = {
  "dev.bg": devFixture,
  "jobs.bg": jobsFixture,
  "jobtiger.bg": tigerFixture,
  "zaplata.bg": zaplataFixture,
  "linkedin.com": linkedinFixture,
};

/** A good link on each site, and the registrable domain a look-alike would imitate. */
const SITE: Record<ExternalSourceId, { link: string; domain: string }> = {
  "dev.bg": { link: "https://dev.bg/company/jobads/example-ltd-a/", domain: "dev.bg" },
  "jobs.bg": { link: "https://www.jobs.bg/job/9000100", domain: "jobs.bg" },
  "jobtiger.bg": { link: "https://www.jobtiger.bg/obiavi-za-rabota/a-9000100-1", domain: "jobtiger.bg" },
  "zaplata.bg": { link: "https://www.zaplata.bg/job/9000100", domain: "zaplata.bg" },
  "linkedin.com": { link: "https://www.linkedin.com/jobs/view/4000000100/", domain: "linkedin.com" },
};

const ALL_DOMAINS = Object.values(SITE).map((s) => s.domain);

function isOnSite(source: JobSource, link: string): boolean {
  const url = new URL(link);
  return url.protocol === "https:" && url.username === "" && url.password === "" && url.port === "" && source.matches(url) && sourceForUrl(link)?.id === source.id;
}

const OPTIONAL_JOB_KEYS = new Set(["closed", "validThrough", "remote"]);
const JOB_KEYS = ["city", "company", "description", "postedAt", "salaryText", "source", "sourceJobId", "techStack", "title", "url"];

describe.each(JOB_SOURCES.map((s) => [s.id, s] as const))("%s", (id, source) => {
  const fixture = FIXTURES[id];
  const { link } = SITE[id];

  it("has a synthetic fixture that says so, and maps its good ads to the exact ExternalJob shape", () => {
    expect(fixture._comment).toMatch(/SYNTHETIC/);
    expect(fixture._comment).toMatch(/NOT verified/);
    const jobs = mapDataset(source, fixture.items);
    expect(jobs).toHaveLength(3);
    for (const job of jobs) {
      expect(Object.keys(job).filter(key => !OPTIONAL_JOB_KEYS.has(key)).sort()).toEqual(JOB_KEYS);
      expect(job.source).toBe(id);
      expect(job.title.length).toBeGreaterThan(0);
      expect(job.sourceJobId.length).toBeGreaterThan(0);
      expect(Array.isArray(job.techStack)).toBe(true);
      expect(isOnSite(source, job.url)).toBe(true);
    }
  });

  it("never gives a link outside its own site, whatever item it is fed (every fixture, every site)", () => {
    for (const [fixtureId, other] of Object.entries(FIXTURES)) {
      for (const item of other.items) {
        const job = source.toExternalJob(item);
        if (job) expect(isOnSite(source, job.url), `${id} <- ${fixtureId}: ${job.url}`).toBe(true);
        // an ad from another site's fixture is never an ad of this site
        if (fixtureId !== id) expect(job, `${id} <- ${fixtureId}`).toBeNull();
      }
    }
  });

  it("drops an item whose link is not https on the site, in every link field it reads", () => {
    const hostile = [
      "http://" + SITE[id].domain + "/x",
      "javascript:alert(1)",
      "data:text/html,<b>x</b>",
      "//" + SITE[id].domain + "/x",
      "/job/1",
      SITE[id].domain + "/job/1",
      "https://evil.example/job/1",
      `https://${SITE[id].domain}.evil.example/job/1`,
      `https://evil-${SITE[id].domain}/job/1`,
      `https://evil${SITE[id].domain}/job/1`,
      `https://${SITE[id].domain}x/job/1`,
      `https://${SITE[id].domain}@evil.example/job/1`,
      `https://user:pw@${SITE[id].domain}/job/1`,
      `https://${SITE[id].domain}:444/job/1`,
      `https://evil.example/#@${SITE[id].domain}`,
      `https://evil.example/?u=https://${SITE[id].domain}/job/1`,
      `https://evil.example/https://${SITE[id].domain}/job/1`,
      `https://${SITE[id].domain}/job/1 https://evil.example`,
      `https://${SITE[id].domain}/\njob`,
      ...ALL_DOMAINS.filter((d) => d !== SITE[id].domain).map((d) => `https://www.${d}/job/1`),
      "",
      "   ",
      "https://",
    ];
    for (const key of ["url", "jobUrl", "link"]) {
      for (const bad of hostile) {
        expect(source.toExternalJob({ title: "Dev", [key]: bad }), `${key}: ${bad}`).toBeNull();
      }
    }
  });

  it("does not turn another link field (applyUrl, companyUrl, website, ...) into the ad's link", () => {
    for (const key of ["applyUrl", "companyUrl", "companyWebsite", "website", "externalUrl", "posterProfileUrl"]) {
      expect(source.toExternalJob({ title: "Dev", [key]: link }), key).toBeNull();
    }
    const out = source.toExternalJob({ title: "Dev", url: link, jobUrl: link, applyUrl: "https://careers.example.com/apply", companyUrl: "https://example.com", website: "https://example.org" });
    expect(out?.url).toBeTruthy();
    expect(JSON.stringify(out)).not.toMatch(/example\.(com|org)/);
  });

  it("needs a non-empty title", () => {
    for (const title of [undefined, null, "", "   ", "\u0000​", 5, {}, [], ["x"]]) {
      expect(source.toExternalJob({ title, jobTitle: title, url: link }), JSON.stringify(title)).toBeNull();
    }
    expect(source.toExternalJob({ title: "Dev", jobTitle: "Dev", url: link })?.title).toBe("Dev");
  });

  it("is deterministic, and one ad has one id and one url with or without tracking parameters", () => {
    const plain = source.toExternalJob({ title: "Dev", url: link });
    const tracked = source.toExternalJob({ title: "Dev", url: `${link}?utm_source=a&utm_campaign=b&trackingId=c#frag` });
    expect(plain).not.toBeNull();
    expect(tracked).toEqual(plain);
    expect(source.toExternalJob({ title: "Dev", url: link })).toEqual(plain);
    expect(plain!.url).toMatch(/^https:\/\//);
    expect(plain!.url).not.toMatch(/[?#]/);
  });

  it("caps huge fields and stays fast", () => {
    const started = Date.now();
    const out = source.toExternalJob({
      title: "x".repeat(1_000_000),
      url: link,
      company: "c".repeat(1_000_000),
      companyName: "c".repeat(1_000_000),
      city: "z".repeat(1_000_000),
      location: "z".repeat(1_000_000),
      salary: "s".repeat(1_000_000),
      description: "y ".repeat(5_000_000),
      jobDescription: "<p>".repeat(1_000_000),
      requirements: "r".repeat(1_000_000),
      techStack: ["t".repeat(1_000_000), ...Array.from({ length: 100_000 }, (_, i) => `t${i}`)],
    });
    expect(out).not.toBeNull();
    expect(out!.title).toHaveLength(MAX_TITLE_LENGTH);
    expect(out!.company!.length).toBeLessThanOrEqual(200);
    expect(out!.city!.length).toBeLessThanOrEqual(120);
    expect(out!.salaryText!.length).toBeLessThanOrEqual(100);
    expect(out!.description!.length).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
    expect(out!.techStack.length).toBeLessThanOrEqual(50);
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it("removes control characters from everything it returns", () => {
    const out = source.toExternalJob({
      title: "De\u0000v\u0007 ‮Engineer",
      url: link,
      company: "Ex\u0000ample​ Ltd",
      companyName: "Ex\u0000ample​ Ltd",
      city: "Sof\u0000ia",
      location: "Sof\u0000ia",
      description: "Line\u0000 one\r\nLine\u0007 two",
      descriptionMarkdown: "Line\u0000 one\r\nLine\u0007 two",
      jobDescription: "Line\u0000 one\r\nLine\u0007 two",
      techStack: ["Re\u0000act"],
    })!;
    const text = JSON.stringify(out);
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      expect(c < 32 || (c >= 127 && c <= 159) || (c >= 0x200b && c <= 0x200f) || (c >= 0x202a && c <= 0x202e)).toBe(false);
    }
    expect(out.title).toBe("Dev Engineer");
  });

  it("removes hidden Unicode characters too: tag characters, bidi marks, fillers, variation selectors", () => {
    // U+E0049.. are the "tag" characters: invisible, and a way to hide an instruction in an ad that a model later reads
    const tags = String.fromCodePoint(0xe0049, 0xe0067, 0xe006e, 0xe006f, 0xe0072, 0xe0065);
    const hidden = `${tags}\u061c\u180e\u3164\u034f\ufe0f\u2066\u00ad`;
    const out = source.toExternalJob({
      title: `Dev${hidden}`,
      url: link,
      company: `Ex${hidden}ample Ltd`,
      companyName: `Ex${hidden}ample Ltd`,
      city: `Sof${hidden}ia`,
      location: `Sof${hidden}ia`,
      description: `Line${hidden} one\n${hidden}\nLine two`,
      descriptionMarkdown: `Line${hidden} one\n${hidden}\nLine two`,
      jobDescription: `Line${hidden} one\n${hidden}\nLine two`,
      techStack: [`Re${hidden}act`],
    })!;
    expect(out.title).toBe("Dev");
    expect(JSON.stringify(out)).not.toMatch(/[\p{Cf}\p{Default_Ignorable_Code_Point}]/u);
    expect(JSON.stringify(out)).not.toContain(String.fromCodePoint(0xe0049));
  });

  it("never throws on garbage", () => {
    const circular: Record<string, unknown> = { title: "Dev", url: link };
    circular.self = circular;
    circular.list = [circular];
    const throwingGetter = Object.defineProperty({ title: "Dev" }, "url", { get() { throw new Error("boom"); }, enumerable: true });
    const throwingProxy = new Proxy({}, { get() { throw new Error("boom"); }, has() { throw new Error("boom"); }, ownKeys() { throw new Error("boom"); }, getOwnPropertyDescriptor() { throw new Error("boom"); } });
    const revoked = Proxy.revocable({}, {});
    revoked.revoke();
    class Odd { title = "Dev"; url = link; }
    const nullProto = Object.assign(Object.create(null) as Record<string, unknown>, { title: "Dev", url: link });
    const garbage: unknown[] = [
      null, undefined, "", "string", "{\"title\":\"x\"}", 0, 42, -1, NaN, Infinity, true, false, BigInt(10), Symbol("x"), () => 1, new Date(0), /re/, new Map(), new Set([1]),
      [], [1, 2, 3], [{ title: "Dev", url: link }], {}, { title: 1 }, { title: "Dev" }, { url: link }, { title: "Dev", url: 5 }, { title: "Dev", url: {} }, { title: "Dev", url: [link] }, { title: "Dev", url: null },
      { title: { a: { b: [1, { c: 2 }] } }, url: [link], company: [[[]]], city: { name: { name: {} } }, salary: { min: {}, max: [] }, techStack: [[["x"]], { name: {} }, null], postedAt: {}, description: { a: 1 } },
      { title: Symbol("t"), url: Symbol("u"), company: Symbol("c"), description: Symbol("d"), techStack: Symbol("s"), salary: Symbol("s") },
      { title: BigInt(10), url: link, company: BigInt(10), id: BigInt(10), salaryMin: BigInt(10) },
      { title: "Dev", url: link, id: { toString() { throw new Error("boom"); } }, company: { name: { toString() { throw new Error("boom"); } } } },
      { title: "Dev", url: link, id: Infinity, salaryMin: NaN, salaryMax: -Infinity, postedAt: 1e300, datePosted: "9999-99-99" },
      { title: "Dev", url: link, techStack: Array.from({ length: 10_000 }, () => ({ name: { name: "x" } })) },
      { title: "Dev", url: link, description: Array.from({ length: 10_000 }, () => [1, 2, 3]) },
      // a value that throws on every check, nested in each kind of field: the mapper's own backstop must catch it
      { title: "Dev", url: link, techStack: revoked.proxy },
      { title: "Dev", url: link, description: revoked.proxy, descriptionMarkdown: revoked.proxy },
      { title: "Dev", url: link, company: revoked.proxy, city: revoked.proxy, salary: revoked.proxy, postedAt: revoked.proxy },
      circular, throwingGetter, throwingProxy, revoked.proxy, new Odd(), nullProto,
      JSON.parse('{"__proto__": {"title": "Evil", "url": "https://evil.example/"}, "title": "Dev", "url": "' + link + '"}'),
      JSON.parse('{"constructor": {"name": "x"}, "toString": "x", "title": "Dev", "url": "' + link + '"}'),
    ];
    for (const item of garbage) {
      let result: ReturnType<typeof source.toExternalJob> = null;
      expect(() => { result = source.toExternalJob(item); }, String(typeof item)).not.toThrow();
      if (result) expect(isOnSite(source, (result as { url: string }).url)).toBe(true);
    }
    // a prototype with a title and a link is not data: only own properties are read
    const inherited = Object.create({ title: "Dev", url: link }) as unknown;
    expect(source.toExternalJob(inherited)).toBeNull();
  });

  it("mapDataset keeps one ad per link and survives anything that is not an array", () => {
    const good = fixture.items.find((i) => source.toExternalJob(i) !== null)!;
    expect(mapDataset(source, [good, good, null, 5, "x"])).toHaveLength(1);
    for (const junk of [null, undefined, "x", 5, {}, { length: 3 }, true]) expect(mapDataset(source, junk)).toEqual([]);
    expect(mapDataset({ toExternalJob: () => { throw new Error("boom"); } }, [1, 2])).toEqual([]);
  });

  it("builds the keyword search input from a clamped keyword and result count", () => {
    const flat = (input: Record<string, unknown>) => ({
      keyword: (input.searchQuery ?? (input.titles as string[] | undefined)?.[0]) as string,
      count: (input.maxResults ?? input.rows) as number,
    });
    const { keyword, count } = flat(source.searchInput(`\u0000 ${"a\u0007b ".repeat(100)}`, 9999));
    expect(keyword.length).toBeLessThanOrEqual(MAX_KEYWORD_LENGTH);
    expect(keyword).toBe(keyword.trim());
    expect(JSON.stringify(keyword)).not.toMatch(/\\u00/);
    expect(count).toBe(50);
    for (const n of [0, -1, NaN, Infinity, 1e9, 2.5, "7", null, undefined]) {
      const c = flat(source.searchInput("dev", n as number)).count;
      expect(Number.isInteger(c) && c >= 1 && c <= 50, String(n)).toBe(true);
    }
    // never throws, even on garbage
    for (const junk of [null, undefined, 5, {}, [], Symbol("x")]) {
      expect(() => source.searchInput(junk as unknown as string, junk as unknown as number)).not.toThrow();
    }
    expect(flat(source.searchInput(junkKeyword(), 20)).keyword).toBe("");
  });

  it("refuses to build a single-link input for any link that is not https on the site", () => {
    for (const bad of [
      "http://" + SITE[id].domain + "/x",
      "javascript:alert(1)",
      "https://evil.example/x",
      `https://${SITE[id].domain}.evil.example/x`,
      `https://evil-${SITE[id].domain}/x`,
      `https://${SITE[id].domain}@evil.example/x`,
      `https://user:pw@${SITE[id].domain}/x`,
      `https://${SITE[id].domain}:444/x`,
      ...ALL_DOMAINS.filter((d) => d !== SITE[id].domain).map((d) => `https://www.${d}/x`),
      "",
      "not a link",
    ]) {
      expect(source.urlInput(bad), bad).toBeNull();
    }
    for (const junk of [null, undefined, 5, {}, [], Symbol("x")]) expect(() => source.urlInput(junk as unknown as string)).not.toThrow();
  });

  it("only ever hands an on-site link to the actor", () => {
    const input = source.urlInput(link);
    if (input === null) return; // jobs.bg and zaplata.bg cannot open a single link
    const urls = (input.startUrls as { url: string }[]).map((u) => u.url);
    expect(urls).toHaveLength(1);
    for (const u of urls) expect(isOnSite(source, u)).toBe(true);
  });

  it("matches its own site exactly or as a subdomain, and never another site or a look-alike", () => {
    const own = SITE[id].domain;
    expect(source.matches(new URL(`https://${own}/x`))).toBe(true);
    expect(source.matches(new URL(link))).toBe(true);
    for (const host of [`evil-${own}`, `evil${own}`, `${own}.evil.com`, `www.${own}.evil.com`, `${own}x`, `x${own}`, own.replace(".", "-") + ".example"]) {
      expect(source.matches(new URL(`https://${host}/x`)), host).toBe(false);
    }
    for (const other of ALL_DOMAINS.filter((d) => d !== own)) {
      expect(source.matches(new URL(`https://${other}/x`)), other).toBe(false);
      expect(source.matches(new URL(`https://www.${other}/x`)), other).toBe(false);
    }
    // the path or query mentioning the site is not the host
    expect(source.matches(new URL(`https://evil.example/${own}`))).toBe(false);
    expect(source.matches(new URL(`https://evil.example/?next=https://${own}/`))).toBe(false);
  });

  it("is registered once with the id, name and actor the registry knows", () => {
    expect(JOB_SOURCES.filter((s) => s.id === id)).toEqual([source]);
    expect(source.actor).toMatch(/^[a-z0-9-]+\/[a-z0-9-]+$/);
    expect(source.name.length).toBeGreaterThan(0);
  });
});

function junkKeyword(): string {
  return " \u0000\u0007​\n\t ";
}
