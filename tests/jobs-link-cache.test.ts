import { describe, expect, it } from "vitest";
import { fakeSites, makeJobsWorld, type FakeItem } from "@/lib/jobs/fakes";
import { startLinkImport } from "@/lib/jobs/link-import";
import { HOUR_MS } from "@/lib/jobs/limits";
import { advanceRun } from "@/lib/jobs/runs";

/**
 * A pasted link whose ad is saved under ANOTHER address (the actor returns its own canonical link) must still be
 * recognised the next time it is pasted: otherwise every paste of such a link would start a paid run again.
 * All with fake sites, a fake Apify and an in-memory store: no network, no database.
 */

const sites = fakeSites();
const ALL = [sites.dev, sites.jobsbg, sites.tiger, sites.zaplata, sites.linkedin];
const USER = "user-aaaa";
const OTHER = "user-bbbb";

/** The address the person pastes, and the one the (fake) actor returns for the same ad. */
const PASTED = "https://www.dev.bg/jobads/junior-react-123?utm_source=newsletter";
const AD: FakeItem = { id: "r1", title: "Junior React Developer", url: "https://dev.bg/company/example/jobads/junior-react", company: "Example Ltd", stack: ["React"] };

function world() {
  const w = makeJobsWorld(ALL, { env: {} });
  w.apify.plans.set(sites.dev.actor, { items: [AD] });
  return w;
}

async function firstRead(w: ReturnType<typeof world>) {
  const started = await startLinkImport(w.deps, { userId: USER, rawLink: PASTED });
  if (!started.ok || started.kind !== "polling") throw new Error("expected a run to start");
  const polled = await advanceRun(w.deps, { runId: started.runId, userId: USER });
  if (!polled.ok || polled.jobs.length !== 1) throw new Error("expected one ad");
  return polled.jobs[0];
}

describe("a pasted link whose ad is saved under another address", () => {
  it("is not found by its pasted address, so the first paste starts exactly one run", async () => {
    const w = world();
    const job = await firstRead(w);
    expect(w.apify.started).toHaveLength(1);
    expect(job.url).toBe("https://dev.bg/company/example/jobads/junior-react");
    expect(await w.store.getJobByUrl("https://www.dev.bg/jobads/junior-react-123")).toBeNull();
  });

  it("is used directly the second time, by the same person or by someone else: no new run", async () => {
    const w = world();
    const job = await firstRead(w);
    w.advance(HOUR_MS);

    const again = await startLinkImport(w.deps, { userId: USER, rawLink: PASTED });
    expect(again).toEqual({ ok: true, kind: "ready", jobId: job.id });
    const other = await startLinkImport(w.deps, { userId: OTHER, rawLink: PASTED });
    expect(other).toEqual({ ok: true, kind: "ready", jobId: job.id });

    expect(w.apify.started).toHaveLength(1);
    // each person gets their own row, and that row is what allows them to open the job
    expect(await w.store.userCanSeeJob(OTHER, job.id)).toBe(true);
    expect(await w.store.userCanSeeJob("user-cccc", job.id)).toBe(false);
  });

  it("is read again once the ad itself is older than 24 hours", async () => {
    const w = world();
    await firstRead(w);
    w.advance(25 * HOUR_MS);
    const again = await startLinkImport(w.deps, { userId: OTHER, rawLink: PASTED });
    expect(again.ok && again.kind).toBe("polling");
    expect(w.apify.started).toHaveLength(2);
  });

  it("reusing a row does not keep old data alive: the age that counts is the ad's, not the row's", async () => {
    const w = world();
    const job = await firstRead(w);
    w.advance(20 * HOUR_MS);
    expect(await startLinkImport(w.deps, { userId: OTHER, rawLink: PASTED })).toEqual({ ok: true, kind: "ready", jobId: job.id });
    // the second person's row is only 10 hours old now, but the ad was fetched 30 hours ago
    w.advance(10 * HOUR_MS);
    const third = await startLinkImport(w.deps, { userId: "user-cccc", rawLink: PASTED });
    expect(third.ok && third.kind).toBe("polling");
    expect(w.apify.started).toHaveLength(2);
  });

  it("never reuses a link run that failed, or one for a different link", async () => {
    const w = world();
    w.apify.plans.set(sites.dev.actor, { status: "FAILED" });
    const started = await startLinkImport(w.deps, { userId: USER, rawLink: PASTED });
    if (!started.ok || started.kind !== "polling") throw new Error("expected a run to start");
    await advanceRun(w.deps, { runId: started.runId, userId: USER });
    expect(w.store.runs[0].status).toBe("failed");

    w.apify.plans.set(sites.dev.actor, { items: [AD] });
    const retry = await startLinkImport(w.deps, { userId: OTHER, rawLink: PASTED });
    expect(retry.ok && retry.kind).toBe("polling");
    const different = await startLinkImport(w.deps, { userId: OTHER, rawLink: "https://dev.bg/company/other/jobads/another-ad" });
    expect(different.ok && different.kind).toBe("polling");
  });

  it("says 'not ready' instead of starting anything when the tables are missing", async () => {
    const w = world();
    w.store.notReady = true;
    expect(await startLinkImport(w.deps, { userId: USER, rawLink: PASTED })).toEqual({ ok: false, reason: "not-ready" });
    expect(w.apify.started).toHaveLength(0);
  });
});
