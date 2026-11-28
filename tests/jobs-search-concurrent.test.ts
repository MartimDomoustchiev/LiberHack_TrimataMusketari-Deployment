import { describe, expect, it } from "vitest";
import { fakeSites, makeRunDeps, type FakeItem } from "@/lib/jobs/fakes";
import { allowedStarts, linkWithinLimit, searchWithinLimit, USER_LINKS_PER_DAY, USER_SEARCHES_PER_DAY } from "@/lib/jobs/limits";
import { startLinkImport } from "@/lib/jobs/link-import";
import { runView } from "@/lib/jobs/runs";
import { startSearch } from "@/lib/jobs/search";

/**
 * Parallel requests (review finding): the limits used to be read before the rows were written, so any number of
 * requests sent at once all got through. Now rows are reserved first and the numbers are read again.
 * The fake clock ticks by one millisecond per request, like real requests that arrive one after another.
 */

const sites = fakeSites();
const SOURCES = [sites.dev, sites.tiger, sites.linkedin];
const USER = "user-aaaa";

function world(opts: { maxRunsPerDay?: number } = {}) {
  const w = makeRunDeps(SOURCES, { maxRunsPerDay: opts.maxRunsPerDay });
  w.deps.now = () => new Date(w.clock.ms++);
  return w;
}

describe("parallel searches", () => {
  it("12 searches at once from one person: at most 10 get through, and never more runs than the global cap", async () => {
    const w = world({ maxRunsPerDay: 6 });
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => startSearch(w.deps, { userId: USER, keyword: `keyword ${i}` })));
    const ok = results.filter((r) => r.ok).length;
    expect(ok).toBeLessThanOrEqual(USER_SEARCHES_PER_DAY);
    expect(w.apify.started.length).toBeLessThanOrEqual(6);
    // nothing is left behind: a refused request gave its rows back, so only accepted searches count
    const startTimes = new Set(w.store.runs.map((r) => r.startedAt));
    expect(startTimes.size).toBeLessThanOrEqual(USER_SEARCHES_PER_DAY);
  });

  it("with room for everything, 10 parallel searches all work and the 11th and 12th are refused as 'limit'", async () => {
    const w = world();
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => startSearch(w.deps, { userId: USER, keyword: `keyword ${i}` })));
    expect(results.filter((r) => r.ok)).toHaveLength(USER_SEARCHES_PER_DAY);
    expect(results.filter((r) => !r.ok && r.reason === "limit")).toHaveLength(2);
    expect(w.apify.started).toHaveLength(USER_SEARCHES_PER_DAY * SOURCES.length);
  });

  it("a refused parallel search starts nothing and leaves no row", async () => {
    const w = world({ maxRunsPerDay: 0 });
    const results = await Promise.all(Array.from({ length: 5 }, () => startSearch(w.deps, { userId: USER, keyword: "react" })));
    expect(results.every((r) => !r.ok)).toBe(true);
    expect(w.apify.started).toHaveLength(0);
    expect(w.store.runs).toHaveLength(0);
  });

  it("two identical searches at once, the second after the first has its run ids: the second follows the same Apify runs", async () => {
    const w = world();
    const first = await startSearch(w.deps, { userId: USER, keyword: "react" });
    expect(first.ok).toBe(true);
    const startedAfterFirst = w.apify.started.length;
    w.advance(1000);
    const second = await startSearch(w.deps, { userId: "user-bbbb", keyword: "react" }); // the first is still running
    expect(second.ok).toBe(true);
    expect(w.apify.started).toHaveLength(startedAfterFirst); // no duplicate paid run
    const ids = (r: typeof first) => (r.ok ? r.runs.map((x) => w.store.runs.find((row) => row.id === x.id)?.apifyRunId) : []);
    expect(ids(second)).toEqual(ids(first));
    // the follower's row is its own and is polled on its own
    expect(w.store.runs.filter((r) => r.userId === "user-bbbb").every((r) => r.status === "running")).toBe(true);
  });
});

describe("parallel link imports", () => {
  const AD: FakeItem = { id: "a", title: "Junior Developer", url: "https://dev.bg/company/example/jobads/x", description: "text", stack: ["React"] };
  void AD;

  it("30 different links at once from one person: at most 20 start a run", async () => {
    const w = world();
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) => startLinkImport(w.deps, { userId: USER, rawLink: `https://dev.bg/company/example/jobads/job-${i}` })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(USER_LINKS_PER_DAY);
    expect(w.apify.started.length).toBeLessThanOrEqual(USER_LINKS_PER_DAY);
    expect(results.filter((r) => !r.ok && r.reason === "limit")).toHaveLength(10);
    expect(w.store.runs.filter((r) => r.userId === USER)).toHaveLength(USER_LINKS_PER_DAY); // refused ones gave their rows back
  });

  it("30 link imports at once under a small global cap never start more runs than the cap", async () => {
    const w = world({ maxRunsPerDay: 4 });
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) => startLinkImport(w.deps, { userId: `user-${i}`, rawLink: `https://dev.bg/company/example/jobads/job-${i}` })),
    );
    expect(w.apify.started.length).toBeLessThanOrEqual(4);
    expect(results.filter((r) => r.ok).length).toBeLessThanOrEqual(4);
    expect(results.some((r) => !r.ok && r.reason === "busy")).toBe(true);
  });

  it("a link already read for this person adds no new row when pasted again", async () => {
    const w = world();
    w.apify.plans.set(sites.dev.actor, { items: [{ id: "a", title: "Junior Developer", url: "https://dev.bg/company/example/jobads/x", stack: ["React"] }] });
    const started = await startLinkImport(w.deps, { userId: USER, rawLink: "https://dev.bg/company/example/jobads/x" });
    expect(started.ok && started.kind).toBe("polling");
    const { advanceRun } = await import("@/lib/jobs/runs");
    if (started.ok && started.kind === "polling") await advanceRun(w.deps, { runId: started.runId, userId: USER });
    const rows = w.store.runs.length;
    for (let i = 0; i < 5; i++) {
      const again = await startLinkImport(w.deps, { userId: USER, rawLink: "https://dev.bg/company/example/jobads/x" });
      expect(again.ok && again.kind).toBe("ready");
    }
    expect(w.store.runs).toHaveLength(rows);
  });
});

describe("the pure rules", () => {
  it("searchWithinLimit counts only EARLIER searches, so every parallel request ranks itself the same way", () => {
    const times = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, 10, 28, 10, 0, i)).toISOString());
    expect(times.map((t) => searchWithinLimit(times, t)).filter(Boolean)).toHaveLength(10);
    expect(searchWithinLimit([times[0], times[0], times[0]], times[0])).toBe(true); // one search = one shared time
  });

  it("linkWithinLimit orders by time, then id", () => {
    const at = "2026-11-28T10:00:00.000Z";
    const starts = Array.from({ length: 22 }, (_, i) => ({ id: `id-${String(i).padStart(2, "0")}`, startedAt: at }));
    expect(starts.filter((s) => linkWithinLimit(starts, s.id))).toHaveLength(20);
    expect(linkWithinLimit(starts, "missing")).toBe(false);
  });

  it("allowedStarts: used runs count once each, pending rows queue up, stale pending rows are ignored", () => {
    const now = Date.parse("2026-11-28T10:00:00.000Z");
    const iso = (ms: number) => new Date(now + ms).toISOString();
    const commits = [
      { id: "u1", apifyRunId: "r1", startedAt: iso(-5000), status: "running" as const },
      { id: "u2", apifyRunId: "r1", startedAt: iso(-4000), status: "done" as const }, // a reused row: same run, counted once
      { id: "stale", apifyRunId: null, startedAt: iso(-60 * 60_000), status: "running" as const }, // never got its run id long ago
      { id: "p1", apifyRunId: null, startedAt: iso(0), status: "running" as const },
      { id: "p2", apifyRunId: null, startedAt: iso(1), status: "running" as const },
      { id: "p3", apifyRunId: null, startedAt: iso(2), status: "running" as const },
    ];
    expect([...allowedStarts(commits, ["p1", "p2", "p3"], 3, now)].sort()).toEqual(["p1", "p2"]);
    expect([...allowedStarts(commits, ["p3"], 3, now)]).toEqual([]); // p3 would be the 4th
    expect([...allowedStarts(commits, ["p1", "p2", "p3"], 0, now)]).toEqual([]);
  });

  it("runView is unchanged for a followed row", () => {
    expect(runView({ id: "x", userId: "u", source: "dev_bg", keyword: "k", url: null, apifyRunId: "r", status: "running", resultIds: [], error: null, startedAt: "", finishedAt: null }, "dev.bg").error).toBeNull();
  });
});
