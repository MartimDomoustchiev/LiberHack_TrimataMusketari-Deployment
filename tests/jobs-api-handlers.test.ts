import { describe, expect, it } from "vitest";
import { normalizeSkill, type SkillKey } from "@/lib/compat/contracts-shim";
import { MAX_BODY_LENGTH, handleRunGet, handleSearchPost, originAllowed, requestOriginOf, type ApiDeps } from "@/lib/jobs/api";
import { fakeSites, makeRunDeps, type FakeItem } from "@/lib/jobs/fakes";
import { RUN_DEADLINE_MS } from "@/lib/jobs/limits";
import type { ListingLike } from "@/lib/jobs/cards";

const sites = fakeSites();
const SITE = "https://www.tiketko.top";
const USER = "user-aaaa";
const OTHER = "user-bbbb";

const ad = (host: string, tag: string, extra: FakeItem = {}): FakeItem => ({
  id: tag,
  title: `Junior ${tag}`,
  url: `https://${host}/jobs/${tag}`,
  company: "Example Ltd",
  city: "Sofia",
  description: "PRIVATE FULL DESCRIPTION",
  stack: ["React"],
  ...extra,
});

function world(opts: { listings?: ListingLike[]; ownThrows?: boolean; maxRunsPerDay?: number } = {}) {
  const w = makeRunDeps([sites.dev, sites.tiger, sites.zaplata, sites.linkedin], { maxRunsPerDay: opts.maxRunsPerDay });
  const levels = new Map<SkillKey, number>([[normalizeSkill("react"), 80]]);
  const api: ApiDeps = {
    run: w.deps,
    siteOrigin: SITE,
    loadLevels: async () => levels,
    ownListings: async () => {
      if (opts.ownThrows) throw new Error("db down");
      return opts.listings ?? [];
    },
    ownSiteName: "OneForAll",
  };
  return { ...w, api };
}
type World = ReturnType<typeof world>;

const post = (w: World, body: unknown, over: { origin?: string | null; userId?: string; raw?: string } = {}) =>
  handleSearchPost(
    { origin: over.origin === undefined ? SITE : over.origin, rawBody: over.raw ?? JSON.stringify(body), userId: over.userId ?? USER },
    w.api,
  );

type StartBody = { runs: { id: string; source: string; name: string }[]; own: unknown[] };
type RunBody = { run: { id: string; source: string; name: string; status: string; error: string | null }; jobs: Record<string, unknown>[] };

describe("the Origin check also accepts the origin the request arrived on (previews, aliases)", () => {
  const PREVIEW = "https://liber-hack-git-x-team.vercel.app";

  it("accepts the request's own origin besides the site's, and still refuses any other site", () => {
    expect(originAllowed(PREVIEW, SITE, PREVIEW)).toBe(true);
    expect(originAllowed(SITE, SITE, PREVIEW)).toBe(true);
    expect(originAllowed("https://evil.example", SITE, PREVIEW)).toBe(false);
    expect(originAllowed("null", SITE, "null")).toBe(false);
    expect(originAllowed(null, SITE, PREVIEW)).toBe(false);
    expect(originAllowed(PREVIEW, "", null)).toBe(false); // malformed SITE_URL and no request origin: nothing is allowed
  });

  it("requestOriginOf reads the forwarding headers first, then Host, then the URL, and never trusts a bad scheme", () => {
    const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });
    expect(requestOriginOf("http://localhost:3000/api/jobs/search", h({}))).toBe("http://localhost:3000");
    expect(requestOriginOf("http://internal:3000/x", h({ host: "liber-hack.vercel.app", "x-forwarded-proto": "https" }))).toBe("https://liber-hack.vercel.app");
    expect(requestOriginOf("http://internal/x", h({ "x-forwarded-host": "a.example, b.example", "x-forwarded-proto": "https" }))).toBe("https://a.example");
    expect(requestOriginOf("http://internal/x", h({ "x-forwarded-proto": "javascript" }))).toBeNull();
    expect(requestOriginOf("not a url", h({}))).toBeNull();
  });

  it("a POST from a preview works with that preview's origin, and a cross-site POST to it does not", async () => {
    const w = world();
    const ok = await handleSearchPost({ origin: PREVIEW, requestOrigin: PREVIEW, rawBody: JSON.stringify({ keyword: "react" }), userId: USER }, w.api);
    expect(ok.status).toBe(200);
    const evil = await handleSearchPost({ origin: "https://evil.example", requestOrigin: PREVIEW, rawBody: JSON.stringify({ keyword: "react" }), userId: USER }, w.api);
    expect(evil.status).toBe(403);
  });
});

describe("our own listings come back even when the other sites can't be searched", () => {
  const listing: ListingLike = { id: "l-1", title: "React intern", company: "Example Ltd", city: "Sofia", kind: "internship", paid: false, pay_text: "", skills: ["React"], created_at: "2026-11-01T00:00:00Z" };
  it("not configured, busy and limit still answer with the own cards", async () => {
    const w = world({ listings: [listing], maxRunsPerDay: 0 });
    const busy = await post(w, { keyword: "react" });
    expect(busy.status).toBe(503);
    expect((busy.body as { error: string; own: { key: string }[] }).own.map((c) => c.key)).toEqual(["own:l-1"]);
    w.apify.isConfigured = false;
    const off = await post(w, { keyword: "react" });
    expect((off.body as { error: string }).error).toBe("not-configured");
    expect((off.body as { own: unknown[] }).own).toHaveLength(1);
  });
});

describe("originAllowed (CSRF check for POST)", () => {
  it("accepts only the site's own origin", () => {
    expect(originAllowed(SITE, SITE)).toBe(true);
    expect(originAllowed("https://www.tiketko.top/", SITE)).toBe(true); // an origin with a path is still that origin
  });

  it("refuses another site, another scheme or port, a missing origin and 'null'", () => {
    for (const bad of ["https://evil.example", "http://www.tiketko.top", "https://www.tiketko.top:8443", "https://tiketko.top", "https://www.tiketko.top.evil.example", "null", "", null, undefined, "not a url"]) {
      expect(originAllowed(bad, SITE)).toBe(false);
    }
  });

  it("refuses everything when the site's own origin is unknown", () => {
    expect(originAllowed(SITE, "")).toBe(false);
  });
});

describe("POST /api/jobs/search", () => {
  it("refuses a foreign or missing Origin before anything is started", async () => {
    const w = world();
    for (const origin of ["https://evil.example", null, "null", "http://www.tiketko.top"]) {
      const res = await post(w, { keyword: "junior developer" }, { origin });
      expect(res).toEqual({ status: 403, body: { error: "forbidden" } });
    }
    expect(w.apify.started).toHaveLength(0);
    expect(w.store.runs).toHaveLength(0);
  });

  it("refuses a body that is not JSON, too big, or has no text keyword", async () => {
    const w = world();
    expect((await post(w, null, { raw: "{not json" })).status).toBe(400);
    expect((await post(w, null, { raw: "null" })).status).toBe(400);
    expect((await post(w, { keyword: 5 })).status).toBe(400);
    expect((await post(w, { keyword: ["a"] })).status).toBe(400);
    expect((await post(w, {})).status).toBe(400);
    expect((await post(w, { keyword: "x".repeat(MAX_BODY_LENGTH + 10) })).status).toBe(413);
    expect((await post(w, { keyword: "a" })).status).toBe(400); // too short
    expect(w.apify.started).toHaveLength(0);
  });

  it("starts one run per site and answers { runs: [{ id, source, name }] } with nothing else per run", async () => {
    const w = world();
    const res = await post(w, { keyword: "Junior Developer" });
    expect(res.status).toBe(200);
    const body = res.body as StartBody;
    expect(body.runs.map((r) => r.name)).toEqual(["dev.bg", "jobtiger.bg", "zaplata.bg", "LinkedIn"]);
    for (const run of body.runs) {
      expect(Object.keys(run).sort()).toEqual(["id", "name", "source"]);
      expect(run.id).toMatch(/^[0-9a-f-]{36}$/);
    }
    expect(w.apify.started).toHaveLength(4);
  });

  it("adds our own listings as the sixth source, with compatibility, no original link", async () => {
    const w = world({
      listings: [{ id: "L1", title: "React intern", company: "Pixel", city: "Sofia", kind: "internship", paid: false, pay_text: "", skills: ["React"], created_at: "2026-11-27T10:00:00Z" }],
    });
    const body = (await post(w, { keyword: "react" })).body as StartBody;
    expect(body.own).toHaveLength(1);
    expect(body.own[0]).toMatchObject({ origin: "listing", siteName: "OneForAll", href: "/internships/L1", originalUrl: null, percent: 100 });
  });

  it("still answers when reading our own listings fails", async () => {
    const w = world({ ownThrows: true });
    const res = await post(w, { keyword: "react" });
    expect(res.status).toBe(200);
    expect((res.body as StartBody).own).toEqual([]);
  });

  it("maps the reasons to honest status codes and short codes, never to details", async () => {
    const w = world({ maxRunsPerDay: 0 });
    // the sites can't be searched, but the answer still carries our own listings (an empty list here)
    expect(await post(w, { keyword: "react" })).toEqual({ status: 503, body: { error: "busy", own: [] } });
    w.apify.isConfigured = false;
    expect(await post(w, { keyword: "react" })).toEqual({ status: 503, body: { error: "not-configured", own: [] } });
    w.apify.isConfigured = true;
    w.store.notReady = true;
    expect(await post(w, { keyword: "react" })).toEqual({ status: 503, body: { error: "not-ready", own: [] } });
    expect(await post(w, { keyword: "." })).toEqual({ status: 400, body: { error: "invalid" } }); // no own listings for junk
  });

  it("answers 429 when the person's 10 searches are used up", async () => {
    const w = world();
    for (let i = 0; i < 10; i++) {
      expect((await post(w, { keyword: `keyword ${i}` })).status).toBe(200);
      w.advance(1000);
    }
    expect(await post(w, { keyword: "one more" })).toEqual({ status: 429, body: { error: "limit", own: [] } });
  });
});

describe("GET /api/jobs/search/[id]", () => {
  async function started(w: World, keyword = "junior developer", userId = USER) {
    return ((await post(w, { keyword }, { userId })).body as StartBody).runs;
  }
  const get = (w: World, id: string, userId = USER) => handleRunGet({ id, userId }, w.api);

  it("returns the run's status and, when done, its ads as cards with their compatibility", async () => {
    const w = world();
    w.apify.plans.set(sites.dev.actor, { items: [ad("dev.bg", "a"), ad("dev.bg", "b")] });
    const runs = await started(w);
    const res = await get(w, runs[0].id);
    expect(res.status).toBe(200);
    const body = res.body as RunBody;
    expect(body.run).toEqual({ id: runs[0].id, source: "dev_bg", name: "dev.bg", status: "done", error: null });
    expect(body.jobs).toHaveLength(2);
    expect(body.jobs[0]).toMatchObject({ siteName: "dev.bg", title: "Junior a", originalUrl: "https://dev.bg/jobs/a", percent: 100 });
  });

  it("never returns a description, raw actor data or fields outside the card", async () => {
    const w = world();
    w.apify.plans.set(sites.linkedin.actor, { items: [ad("linkedin.com", "x", { posterName: "Ivan Test", secret: "RAW-ACTOR-FIELD" })] });
    const runs = await started(w);
    const body = (await get(w, runs[3].id)).body as RunBody;
    expect(Object.keys(body.jobs[0]).sort()).toEqual(["alsoOn", "city", "company", "href", "id", "key", "origin", "originalUrl", "percent", "postedAt", "salaryText", "siteName", "source", "title"]);
    const text = JSON.stringify(body);
    for (const leaked of ["PRIVATE FULL DESCRIPTION", "Ivan", "RAW-ACTOR-FIELD", "poster", "apifyRunId", "datasetId"]) expect(text).not.toContain(leaked);
  });

  it("shows nothing but the status while the run is going", async () => {
    const w = world();
    w.apify.plans.set(sites.zaplata.actor, { status: "RUNNING" });
    const runs = await started(w);
    const body = (await get(w, runs[2].id)).body as RunBody;
    expect(body).toEqual({ run: { id: runs[2].id, source: "zaplata_bg", name: "zaplata.bg", status: "running", error: null }, jobs: [] });
  });

  it("another person's run is 404, exactly like a run that does not exist, and it is never advanced for them", async () => {
    const w = world();
    w.apify.plans.set(sites.dev.actor, { items: [ad("dev.bg", "a")] });
    const runs = await started(w);
    const calls = w.apify.getRunCalls;
    const theirs = await get(w, runs[0].id, OTHER);
    const missing = await get(w, "00000000-0000-4000-8000-0000000fffff", OTHER);
    expect(theirs).toEqual({ status: 404, body: { error: "not-found" } });
    expect(missing).toEqual(theirs);
    expect(w.apify.getRunCalls).toBe(calls);
    expect(JSON.stringify(theirs)).not.toContain("Junior a");
  });

  it("refuses an id that is not a uuid without asking the database", async () => {
    const w = world();
    for (const bad of ["", "abc", "../../x", "1; drop table job_search_runs", "00000000-0000-4000-8000-00000000000g", " ".repeat(40)]) {
      expect(await get(w, bad)).toEqual({ status: 404, body: { error: "not-found" } });
    }
  });

  it("returns only the jobs of that run", async () => {
    const w = world();
    w.apify.plans.set(sites.dev.actor, { items: [ad("dev.bg", "dev1")] });
    w.apify.plans.set(sites.tiger.actor, { items: [ad("jobtiger.bg", "tiger1"), ad("jobtiger.bg", "tiger2")] });
    const runs = await started(w);
    const dev = (await get(w, runs[0].id)).body as RunBody;
    const tiger = (await get(w, runs[1].id)).body as RunBody;
    expect(dev.jobs.map((j) => j.title)).toEqual(["Junior dev1"]);
    expect(tiger.jobs.map((j) => j.title)).toEqual(["Junior tiger1", "Junior tiger2"]);
  });

  it("with one site failing and one timing out, every other site's results still come back", async () => {
    const w = world();
    w.apify.plans.set(sites.dev.actor, { items: [ad("dev.bg", "a")] });
    w.apify.plans.set(sites.tiger.actor, { status: "FAILED" });
    w.apify.plans.set(sites.zaplata.actor, { status: "RUNNING" }); // never answers
    w.apify.plans.set(sites.linkedin.actor, { items: [ad("linkedin.com", "li")] });
    const runs = await started(w);

    w.advance(RUN_DEADLINE_MS + 1000);
    const answers = await Promise.all(runs.map((r) => get(w, r.id)));
    const bodies = answers.map((a) => a.body as RunBody);
    expect(answers.map((a) => a.status)).toEqual([200, 200, 200, 200]);
    expect(bodies.map((b) => b.run.status)).toEqual(["done", "failed", "failed", "done"]);
    expect(bodies[1].run.error).toBe("failed");
    expect(bodies[2].run.error).toBe("timeout");
    expect(bodies[0].jobs).toHaveLength(1);
    expect(bodies[3].jobs).toHaveLength(1);
    expect(bodies[1].jobs).toEqual([]);
    expect(bodies[2].jobs).toEqual([]);
  });

  it("a second identical search starts no new runs and its runs return the same ads", async () => {
    const w = world();
    w.apify.plans.set(sites.dev.actor, { items: [ad("dev.bg", "a")] });
    const first = await started(w);
    await Promise.all(first.map((r) => get(w, r.id)));
    const startedBefore = w.apify.started.length;
    w.advance(60 * 60_000);
    const second = await started(w, "  JUNIOR   developer ");
    expect(w.apify.started.length).toBe(startedBefore);
    const body = (await get(w, second[0].id)).body as RunBody;
    expect(body.run.status).toBe("done");
    expect(body.jobs.map((j) => j.title)).toEqual(["Junior a"]);
  });

  it("answers 503 'not-ready' when the table is missing", async () => {
    const w = world();
    const runs = await started(w);
    w.store.notReady = true;
    expect(await get(w, runs[0].id)).toEqual({ status: 503, body: { error: "not-ready" } });
  });
});
