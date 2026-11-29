import { describe, expect, it, vi } from "vitest";
import type { ExternalJob } from "@/lib/contracts";
import { FakeApify, fakeSites, makeRunDeps, type FakeItem } from "@/lib/jobs/fakes";
import { DAY_MS, HOUR_MS, JOB_RETENTION_DAYS, RUN_DEADLINE_MS, START_GRACE_MS, USER_SEARCHES_PER_DAY } from "@/lib/jobs/limits";
import { advanceRun } from "@/lib/jobs/runs";
import { startSearch } from "@/lib/jobs/search";
import type { RunView } from "@/lib/jobs/types";

const sites = fakeSites();
const FIVE = [sites.dev, sites.jobsbg, sites.tiger, sites.zaplata, sites.linkedin];
const ENV = { ENABLE_JOBS_BG: "1" };
const HOST: Record<string, string> = { "dev.bg": "dev.bg", "jobs.bg": "jobs.bg", "jobtiger.bg": "jobtiger.bg", "zaplata.bg": "zaplata.bg", "linkedin.com": "linkedin.com" };
const KEYWORD = "junior developer";
const USER = "user-aaaa";

function ads(host: string, tag: string, n = 3): FakeItem[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `${tag}-${i}`,
    title: `${tag} ad ${i}`,
    url: `https://${host}/jobs/${tag}-${i}`,
    company: "Example Ltd",
    city: "Sofia",
    stack: ["React", "TypeScript"],
  }));
}

function world(opts: { sources?: typeof FIVE; maxRunsPerDay?: number; env?: Record<string, string | undefined> } = {}) {
  return makeRunDeps(opts.sources ?? FIVE, { maxRunsPerDay: opts.maxRunsPerDay, env: opts.env ?? ENV });
}
type World = ReturnType<typeof world>;

function plan(w: World, source: (typeof FIVE)[number], p: Parameters<FakeApify["plans"]["set"]>[1]) {
  w.apify.plans.set(source.actor, p);
}

async function search(w: World, userId = USER, keyword: string = KEYWORD): Promise<RunView[]> {
  const result = await startSearch(w.deps, { userId, keyword });
  if (!result.ok) throw new Error(`search refused: ${result.reason}`);
  return result.runs;
}

async function pollAll(w: World, runs: RunView[], userId = USER) {
  return Promise.all(runs.map((r) => advanceRun(w.deps, { runId: r.id, userId })));
}

const byName = (runs: RunView[], name: string) => runs.find((r) => r.name === name)!;

describe("DEN-7 done when: one site failing and one timing out, the others still show", () => {
  it("shows the sites that answered and marks the failed and the timed-out ones", async () => {
    const w = world();
    plan(w, sites.dev, { items: ads("dev.bg", "dev") });
    plan(w, sites.jobsbg, { status: "FAILED" });
    plan(w, sites.tiger, { status: "TIMED-OUT" });
    plan(w, sites.zaplata, { status: "RUNNING" }); // never finishes: our own deadline gives up on it
    plan(w, sites.linkedin, { items: ads("linkedin.com", "li", 2) });

    const runs = await search(w);
    expect(runs.map((r) => r.name)).toEqual(["dev.bg", "jobs.bg", "jobtiger.bg", "zaplata.bg", "LinkedIn"]);
    expect(runs.every((r) => r.status === "running")).toBe(true);

    const first = await pollAll(w, runs);
    const view = (name: string) => {
      const r = first[runs.findIndex((x) => x.name === name)];
      if (!r.ok) throw new Error("poll failed");
      return r;
    };
    expect(view("dev.bg").run.status).toBe("done");
    expect(view("dev.bg").jobs.map((j) => j.title)).toEqual(["dev ad 0", "dev ad 1", "dev ad 2"]);
    expect(view("LinkedIn").run.status).toBe("done");
    expect(view("LinkedIn").jobs).toHaveLength(2);
    expect(view("jobs.bg").run).toMatchObject({ status: "failed", error: "failed" });
    expect(view("jobtiger.bg").run).toMatchObject({ status: "failed", error: "timeout" });
    expect(view("zaplata.bg").run.status).toBe("running"); // still within its time

    // later: the stuck run is given up on, the others are unchanged
    w.advance(RUN_DEADLINE_MS + 1000);
    const stuck = await advanceRun(w.deps, { runId: byName(runs, "zaplata.bg").id, userId: USER });
    expect(stuck.ok && stuck.run).toMatchObject({ status: "failed", error: "timeout" });
    const dev = await advanceRun(w.deps, { runId: byName(runs, "dev.bg").id, userId: USER });
    expect(dev.ok && dev.jobs).toHaveLength(3);
  });

  it("a failing site never changes another site's row", async () => {
    const w = world({ sources: [sites.dev, sites.tiger] });
    plan(w, sites.dev, { status: "FAILED" });
    plan(w, sites.tiger, { items: ads("jobtiger.bg", "t") });
    const runs = await search(w);
    await pollAll(w, runs);
    expect(w.store.runs.map((r) => [r.source, r.status])).toEqual([
      ["dev.bg", "failed"],
      ["jobtiger.bg", "done"],
    ]);
  });
});

describe("DEN-7 done when: a second identical search within 6 hours starts no new runs", () => {
  async function firstSearchDone(w: World, userId = USER) {
    for (const s of FIVE) plan(w, s, { items: ads(HOST[s.id], s.id) });
    const runs = await search(w, userId);
    await pollAll(w, runs, userId);
    return runs;
  }

  it("reuses every finished run, whoever asks, and the rows point at the same results", async () => {
    const w = world();
    const first = await firstSearchDone(w);
    const startedBefore = w.apify.started.length;
    expect(startedBefore).toBe(5);
    const original = w.store.runs.filter((r) => r.userId === USER);
    w.advance(HOUR_MS);

    // same words, different spacing and case: the same search
    const second = await search(w, USER, "  Junior   DEVELOPER ");
    expect(w.apify.started.length).toBe(startedBefore); // no new Apify run
    expect(second.every((r) => r.status === "done")).toBe(true);
    const copies = w.store.runs.filter((r) => r.id !== undefined && second.some((s) => s.id === r.id));
    expect(copies).toHaveLength(5);
    for (const copy of copies) {
      const from = original.find((o) => o.source === copy.source)!;
      expect(copy.resultIds).toEqual(from.resultIds);
      expect(copy.apifyRunId).toBe(from.apifyRunId);
      expect(copy.finishedAt).toBe(from.finishedAt); // the age of the data, not "now"
      expect(copy.keyword).toBe(KEYWORD);
    }

    // reading them costs no Apify call at all
    const calls = { run: w.apify.getRunCalls, items: w.apify.getItemsCalls };
    const polled = await pollAll(w, second);
    expect(polled.every((r) => r.ok && r.jobs.length > 0)).toBe(true);
    expect(w.apify.getRunCalls).toBe(calls.run);
    expect(w.apify.getItemsCalls).toBe(calls.items);
    expect(first).toHaveLength(5);

    // another user gets the same, for free
    w.advance(60_000);
    const other = await search(w, "user-bbbb");
    expect(w.apify.started.length).toBe(startedBefore);
    expect(other.every((r) => r.status === "done")).toBe(true);
    const otherView = await advanceRun(w.deps, { runId: other[0].id, userId: "user-bbbb" });
    expect(otherView.ok && otherView.jobs.length).toBeGreaterThan(0);
  });

  it("starts new runs after 6 hours", async () => {
    const w = world();
    await firstSearchDone(w);
    w.advance(6 * HOUR_MS + 60_000);
    const again = await search(w);
    expect(w.apify.started.length).toBe(10);
    expect(again.every((r) => r.status === "running")).toBe(true);
  });

  it("just inside 6 hours it still reuses", async () => {
    const w = world();
    await firstSearchDone(w);
    w.advance(6 * HOUR_MS - 60_000);
    await search(w);
    expect(w.apify.started.length).toBe(5);
  });

  it("reuse does not renew the 6 hours: a reused row is as old as the data", async () => {
    const w = world();
    await firstSearchDone(w);
    w.advance(5 * HOUR_MS);
    await search(w, "user-bbbb"); // reuses, at 5 h
    w.advance(HOUR_MS + 60_000); // 6 h 1 min after the data was fetched
    await search(w, "user-cccc");
    expect(w.apify.started.length).toBe(10); // the copy made at 5 h did not keep the data alive
  });

  it("does not reuse a failed run: that site is asked again, the others are reused", async () => {
    const w = world();
    for (const s of FIVE) plan(w, s, { items: ads(HOST[s.id], s.id) });
    plan(w, sites.tiger, { status: "FAILED" });
    await pollAll(w, await search(w));
    w.advance(HOUR_MS);
    plan(w, sites.tiger, { items: ads("jobtiger.bg", "tiger") });
    const again = await search(w);
    expect(w.apify.started.length).toBe(6); // 5 + the one failed site
    expect(w.apify.started[5].actor).toBe(sites.tiger.actor);
    expect(again.map((r) => r.status)).toEqual(["done", "done", "running", "done", "done"]);
  });

  it("a different keyword is a different search", async () => {
    const w = world();
    await firstSearchDone(w);
    await search(w, USER, "designer");
    expect(w.apify.started.length).toBe(10);
  });

  it("a search that found nothing is a normal result and is reused too", async () => {
    const w = world({ sources: [sites.dev] });
    plan(w, sites.dev, { items: [] });
    const runs = await search(w);
    const [done] = await pollAll(w, runs);
    expect(done.ok && done.run.status).toBe("done");
    expect(done.ok && done.jobs).toEqual([]);
    await search(w, "user-bbbb");
    expect(w.apify.started.length).toBe(1);
  });

  it("never reuses an actor answer that could not be read (it would be cached for 6 hours)", async () => {
    const w = world({ sources: [sites.dev] });
    plan(w, sites.dev, { items: [{ nothing: "useful" }, { title: "no link" }] });
    const [r] = await pollAll(w, await search(w));
    expect(r.ok && r.run).toMatchObject({ status: "failed", error: "unreadable" });
    await search(w, "user-bbbb");
    expect(w.apify.started.length).toBe(2);
  });
});

describe("limits", () => {
  it("allows 10 searches per user in 24 hours and refuses the 11th, without touching Apify", async () => {
    const w = world({ sources: [sites.dev, sites.tiger] });
    for (let i = 0; i < USER_SEARCHES_PER_DAY; i++) {
      await search(w, USER, `keyword number ${i}`);
      w.advance(1000);
    }
    const started = w.apify.started.length;
    const refused = await startSearch(w.deps, { userId: USER, keyword: "one more" });
    expect(refused).toEqual({ ok: false, reason: "limit" });
    expect(w.apify.started.length).toBe(started);

    // other users are not affected, and the limit is rolling
    expect((await startSearch(w.deps, { userId: "user-bbbb", keyword: "one more" })).ok).toBe(true);
    w.advance(DAY_MS);
    expect((await startSearch(w.deps, { userId: USER, keyword: "one more" })).ok).toBe(true);
  });

  it("starts runs only while the daily cap has room, and says busy when nothing can be served", async () => {
    const w = world({ sources: [sites.dev, sites.tiger, sites.linkedin], maxRunsPerDay: 5 });
    const first = await search(w, USER, "first topic"); // 3 runs
    expect(first.every((r) => r.status === "running")).toBe(true);
    w.advance(1000);
    const second = await search(w, USER, "second topic"); // room for 2
    expect(second.map((r) => r.status)).toEqual(["running", "running", "failed"]);
    expect(second[2]).toMatchObject({ name: "LinkedIn", error: "capped" });
    expect(w.apify.started.length).toBe(5);
    w.advance(1000);
    expect(await startSearch(w.deps, { userId: USER, keyword: "third topic" })).toEqual({ ok: false, reason: "busy" });
    expect(w.apify.started.length).toBe(5);
  });

  it("a reused run costs nothing, so a search is still served when the cap is used up", async () => {
    const w = world({ sources: [sites.dev], maxRunsPerDay: 1 });
    plan(w, sites.dev, { items: ads("dev.bg", "dev") });
    await pollAll(w, await search(w));
    const reused = await search(w, "user-bbbb");
    expect(reused.map((r) => r.status)).toEqual(["done"]);
    expect(w.apify.started.length).toBe(1);
    expect(await startSearch(w.deps, { userId: "user-bbbb", keyword: "something else" })).toEqual({ ok: false, reason: "busy" });
  });

  it("counts reused rows once: they copy the Apify run id", async () => {
    const w = world({ sources: [sites.dev], maxRunsPerDay: 2 });
    plan(w, sites.dev, { items: ads("dev.bg", "dev") });
    await pollAll(w, await search(w));
    for (const user of ["u1", "u2", "u3", "u4"]) await search(w, user); // four reused rows of the same run
    const fresh = await startSearch(w.deps, { userId: "u5", keyword: "fresh topic" });
    expect(fresh.ok).toBe(true); // 1 run used so far, not 5
  });

  it("answers 'not available' without any database or Apify call when Apify is not configured", async () => {
    const w = world();
    w.apify.isConfigured = false;
    expect(await startSearch(w.deps, { userId: USER, keyword: KEYWORD })).toEqual({ ok: false, reason: "not-configured" });
    expect(w.store.runs).toHaveLength(0);
    expect(w.apify.started).toHaveLength(0);
  });

  it("refuses a keyword that is too short or not text", async () => {
    const w = world();
    for (const keyword of ["", " ", "a", "..", undefined, 5, { x: 1 }]) {
      expect(await startSearch(w.deps, { userId: USER, keyword })).toEqual({ ok: false, reason: "invalid" });
    }
    expect(w.store.runs).toHaveLength(0);
  });

  it("deletes ads older than 30 days, once per search start", async () => {
    const w = world({ sources: [sites.dev] });
    await search(w);
    expect(w.store.deletedBefore).toEqual([new Date(w.clock.ms - JOB_RETENTION_DAYS * DAY_MS).toISOString()]);
    w.advance(1000);
    await search(w, USER, "another word");
    expect(w.store.deletedBefore).toHaveLength(2);
  });

  it("removes only ads older than 30 days", async () => {
    const w = world({ sources: [sites.dev] });
    w.store.jobs.push(
      { id: "old", source: "dev.bg", sourceJobId: "o", url: "https://dev.bg/old", title: "Old", company: null, city: null, salaryText: null, postedAt: null, description: null, techStack: [], fetchedAt: new Date(w.clock.ms - 31 * DAY_MS).toISOString(), jobProfileId: null },
      { id: "new", source: "dev.bg", sourceJobId: "n", url: "https://dev.bg/new", title: "New", company: null, city: null, salaryText: null, postedAt: null, description: null, techStack: [], fetchedAt: new Date(w.clock.ms - 2 * DAY_MS).toISOString(), jobProfileId: null },
    );
    await search(w);
    expect(w.store.jobs.map((j) => j.id)).toEqual(["new"]);
  });
});

describe("starting runs", () => {
  it("saves each row BEFORE its run is started, so a paid run always has a row to poll", async () => {
    const w = world({ sources: [sites.dev, sites.tiger] });
    let rowsWhenStarted = -1;
    w.apify.onStart = () => {
      rowsWhenStarted = w.store.runs.filter((r) => r.status === "running" && r.apifyRunId === null).length;
    };
    await search(w);
    expect(rowsWhenStarted).toBeGreaterThan(0);
    expect(w.store.runs.every((r) => r.apifyRunId !== null)).toBe(true);
  });

  it("never starts a run when the table is not ready, and says so", async () => {
    const w = world();
    w.store.notReady = true;
    expect(await startSearch(w.deps, { userId: USER, keyword: KEYWORD })).toEqual({ ok: false, reason: "not-ready" });
    expect(w.apify.started).toHaveLength(0);
  });

  it("asks each actor for 20 ads with the normalised keyword, and a time limit", async () => {
    const w = world({ sources: [sites.dev] });
    await search(w, USER, "  Junior   DEVELOPER ");
    expect(w.apify.started[0]).toMatchObject({ actor: sites.dev.actor, input: { query: "junior developer", max: 20 }, opts: { maxItems: 20 } });
    expect(w.apify.started[0].opts?.timeoutSecs).toBeGreaterThan(0);
  });

  it("marks a site whose run could not be started as failed and still starts the others", async () => {
    const w = world({ sources: [sites.dev, sites.tiger] });
    plan(w, sites.dev, { startError: true });
    const runs = await search(w);
    expect(runs.map((r) => [r.name, r.status, r.error])).toEqual([
      ["dev.bg", "failed", "start-failed"],
      ["jobtiger.bg", "running", null],
    ]);
    expect(w.apify.started).toHaveLength(1);
  });

  it("skips jobs.bg until the team opts in", async () => {
    const w = world({ env: {} });
    const runs = await search(w);
    expect(runs.map((r) => r.name)).not.toContain("jobs.bg");
    expect(runs).toHaveLength(4);
  });
});

describe("advancing a run", () => {
  it("stores closed verdicts, excludes their ids, and filters them out of an older cached result", async () => {
    const w = world({ sources: [sites.dev] });
    const [open, closed] = ads("dev.bg", "dev", 2);
    plan(w, sites.dev, { items: [open, closed] });
    const [previous] = await search(w, USER, "previous keyword");
    await pollAll(w, [previous]);
    w.advance(1_000);
    const check = vi.fn(async (jobs: ExternalJob[]) => new Set([jobs[0].url]));
    w.deps.checkActive = check;
    const [run] = await search(w);
    const [result] = await pollAll(w, [run]);
    expect(result).toMatchObject({ ok: true, jobs: [{ url: open.url }] });
    expect(w.store.runs.find(row => row.id === run.id)?.resultIds).toEqual([w.store.jobs[0].id]);
    expect(await w.store.getJobByUrl(closed.url!)).toMatchObject({ closed: true });
    expect(await advanceRun(w.deps, { runId: previous.id, userId: USER })).toMatchObject({ ok: true, jobs: [{ url: open.url }] });
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("calls the check once across overlapping polls, followers and cached runs", async () => {
    const w = world({ sources: [sites.dev] });
    plan(w, sites.dev, { items: ads("dev.bg", "dev") });
    let complete!: (verdict: Set<string>) => void;
    const verdict = new Promise<Set<string>>(resolve => { complete = resolve; });
    const check = vi.fn(() => verdict);
    w.deps.checkActive = check;
    const [original] = await search(w);
    const [follower] = await search(w, "follower");
    expect(Date.parse(w.store.runs[1].startedAt)).toBeGreaterThan(Date.parse(w.store.runs[0].startedAt));
    const finishing = advanceRun(w.deps, { runId: follower.id, userId: "follower" });
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(1));
    try {
      expect(await advanceRun(w.deps, { runId: original.id, userId: USER })).toMatchObject({ run: { status: "running" } });
    } finally {
      complete(new Set(["https://dev.bg/jobs/dev-0"]));
    }
    expect(await finishing).toMatchObject({ run: { status: "done" }, jobs: [{ title: "dev ad 0" }] });
    const cached = await search(w, "cached-search");
    await pollAll(w, cached, "cached-search");
    await pollAll(w, [original]);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("uses one batch of at most 20 and keeps the full date-rule result when there is no verdict", async () => {
    const w = world({ sources: [sites.dev] });
    const jobs = ads("dev.bg", "dev", 22);
    jobs[0].posted = "2025-01-01";
    plan(w, sites.dev, { items: jobs });
    const check = vi.fn(async (_jobs: ExternalJob[]) => null);
    w.deps.checkActive = check;
    const [result] = await pollAll(w, await search(w));
    expect(result.ok && result.jobs.map(job => job.url)).toEqual(jobs.slice(1).map(job => job.url));
    expect(check).toHaveBeenCalledTimes(1);
    expect(check.mock.calls[0][0]).toHaveLength(20);
    expect(w.store.jobs.every(job => !job.closed)).toBe(true);
  });

  it("saves each ad once, whatever the actor sends: duplicates, recruiter fields and ads from other hosts", async () => {
    const w = world({ sources: [sites.linkedin] });
    plan(w, sites.linkedin, {
      items: [
        { id: "1", title: "Junior Developer", url: "https://www.linkedin.com/jobs/view/1/?trackingId=zz", posterName: "Ivan Test", posterProfileUrl: "https://linkedin.com/in/ivan-test" },
        { id: "1b", title: "Junior Developer again", url: "https://www.linkedin.com/jobs/view/1" },
        { id: "2", title: "From somewhere else", url: "https://evil.example.com/jobs/2" },
        { id: "3", title: "Plain http", url: "http://www.linkedin.com/jobs/view/3" },
        { id: "4", title: "Second real ad", url: "https://www.linkedin.com/jobs/view/4" },
      ],
    });
    const [r] = await pollAll(w, await search(w));
    expect(r.ok && r.jobs.map((j) => j.title)).toEqual(["Junior Developer", "Second real ad"]);
    expect(w.store.jobs).toHaveLength(2);
    expect(JSON.stringify(w.store.jobs)).not.toContain("Ivan");
    expect(JSON.stringify(w.store.jobs)).not.toContain("poster");
    expect(w.store.jobs[0].url).toBe("https://www.linkedin.com/jobs/view/1");
  });

  it("updates an ad that is fetched again instead of adding a second copy, and keeps its saved profile", async () => {
    const w = world({ sources: [sites.dev] });
    plan(w, sites.dev, { items: ads("dev.bg", "dev", 1) });
    await pollAll(w, await search(w));
    w.store.jobs[0].jobProfileId = "profile-1";
    w.advance(7 * HOUR_MS);
    await pollAll(w, await search(w));
    expect(w.store.jobs).toHaveLength(1);
    expect(w.store.jobs[0].jobProfileId).toBe("profile-1");
  });

  it("keeps waiting while Apify says RUNNING", async () => {
    const w = world({ sources: [sites.dev] });
    plan(w, sites.dev, { status: "RUNNING" });
    const runs = await search(w);
    const first = await advanceRun(w.deps, { runId: runs[0].id, userId: USER });
    expect(first.ok && first.run.status).toBe("running");
    w.advance(30_000);
    const later = await advanceRun(w.deps, { runId: runs[0].id, userId: USER });
    expect(later.ok && later.run.status).toBe("running");
  });

  it("keeps waiting while Apify itself does not answer, then gives up at the deadline", async () => {
    const w = world({ sources: [sites.dev] });
    plan(w, sites.dev, { getRunError: true });
    const runs = await search(w);
    const first = await advanceRun(w.deps, { runId: runs[0].id, userId: USER });
    expect(first.ok && first.run.status).toBe("running"); // a transient error is not a failure
    w.advance(RUN_DEADLINE_MS + 1000);
    const later = await advanceRun(w.deps, { runId: runs[0].id, userId: USER });
    expect(later.ok && later.run).toMatchObject({ status: "failed", error: "timeout" });
  });

  it("gives up on a row that never got its run id, but only after a grace period", async () => {
    const w = world({ sources: [sites.dev] });
    const row = await w.store.insertRun({ userId: USER, source: "dev.bg", keyword: KEYWORD, url: null, apifyRunId: null, status: "running", resultIds: [], error: null, startedAt: new Date(w.clock.ms).toISOString(), finishedAt: null });
    expect(((await advanceRun(w.deps, { runId: row.id, userId: USER })) as { run: RunView }).run.status).toBe("running");
    w.advance(START_GRACE_MS + 1000);
    expect(((await advanceRun(w.deps, { runId: row.id, userId: USER })) as { run: RunView }).run).toMatchObject({ status: "failed", error: "interrupted" });
  });

  it("reports an aborted run and a failed run as failed, with different codes", async () => {
    const w = world({ sources: [sites.dev, sites.tiger] });
    plan(w, sites.dev, { status: "ABORTED" });
    plan(w, sites.tiger, { status: "FAILED" });
    const polled = await pollAll(w, await search(w));
    expect(polled.map((r) => r.ok && r.run.error)).toEqual(["aborted", "failed"]);
  });

  it("leaves a finished run alone", async () => {
    const w = world({ sources: [sites.dev] });
    plan(w, sites.dev, { items: ads("dev.bg", "dev") });
    const runs = await search(w);
    await pollAll(w, runs);
    const calls = w.apify.getRunCalls;
    w.advance(RUN_DEADLINE_MS * 3);
    const again = await advanceRun(w.deps, { runId: runs[0].id, userId: USER });
    expect(again.ok && again.run.status).toBe("done");
    expect(w.apify.getRunCalls).toBe(calls);
  });

  it("a slow poll can't undo a finished run", async () => {
    const w = world({ sources: [sites.dev] });
    const row = await w.store.insertRun({ userId: USER, source: "dev.bg", keyword: KEYWORD, url: null, apifyRunId: "run1", status: "done", resultIds: ["a"], error: null, startedAt: "2026-11-28T10:00:00.000Z", finishedAt: "2026-11-28T10:01:00.000Z" });
    await w.store.updateRun(row.id, { status: "failed", error: "timeout" }, true);
    expect((await w.store.getRun(row.id))?.status).toBe("done");
  });

  it("returns the jobs of that run only", async () => {
    const w = world({ sources: [sites.dev, sites.tiger] });
    plan(w, sites.dev, { items: ads("dev.bg", "dev", 2) });
    plan(w, sites.tiger, { items: ads("jobtiger.bg", "tiger", 3) });
    const runs = await search(w);
    const polled = await pollAll(w, runs);
    expect(polled.map((r) => r.ok && r.jobs.length)).toEqual([2, 3]);
    expect(polled[0].ok && polled[0].jobs.every((j) => j.source === "dev.bg")).toBe(true);
  });
});

describe("whose run is it", () => {
  it("another user's run and a run that does not exist look exactly the same", async () => {
    const w = world({ sources: [sites.dev] });
    plan(w, sites.dev, { items: ads("dev.bg", "dev") });
    const runs = await search(w);
    const mine = await advanceRun(w.deps, { runId: runs[0].id, userId: USER });
    expect(mine.ok).toBe(true);
    const theirs = await advanceRun(w.deps, { runId: runs[0].id, userId: "user-bbbb" });
    const missing = await advanceRun(w.deps, { runId: "00000000-0000-4000-8000-0000000fffff", userId: USER });
    expect(theirs).toEqual({ ok: false, reason: "not-found" });
    expect(missing).toEqual(theirs);
  });

  it("someone else's poll never advances or changes my run", async () => {
    const w = world({ sources: [sites.dev] });
    plan(w, sites.dev, { items: ads("dev.bg", "dev") });
    const runs = await search(w);
    await advanceRun(w.deps, { runId: runs[0].id, userId: "user-bbbb" });
    expect(w.apify.getRunCalls).toBe(0);
    expect(w.store.runs[0].status).toBe("running");
  });

  it("answers 'not ready' when the table is missing", async () => {
    const w = world({ sources: [sites.dev] });
    const runs = await search(w);
    w.store.notReady = true;
    expect(await advanceRun(w.deps, { runId: runs[0].id, userId: USER })).toEqual({ ok: false, reason: "not-ready" });
  });
});
