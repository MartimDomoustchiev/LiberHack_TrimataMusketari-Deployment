import { describe, expect, it } from "vitest";
import { isActiveJob } from "@/lib/jobs/activity";
import { jobToRow, mapItems, rowToJob } from "@/lib/jobs/external";
import { fakeSites, makeRunDeps } from "@/lib/jobs/fakes";
import { sourceById } from "@/lib/jobs/registry";
import { advanceRun } from "@/lib/jobs/runs";
import { startSearch } from "@/lib/jobs/search";

const now = new Date("2026-11-29T12:00:00.000Z");
const recent = { postedAt: "2026-11-28", fetchedAt: now.toISOString(), description: null };
const older = (days: number, offset = 0) => new Date(now.getTime() - days * 86_400_000 - offset).toISOString();

describe("external job availability", () => {
  it("expires dated jobs after 30 days regardless of when they were fetched", () => {
    expect(isActiveJob({ ...recent, postedAt: older(30) }, now)).toBe(true);
    expect(isActiveJob({ ...recent, postedAt: older(30, 1) }, now)).toBe(false);
  });

  it("expires jobs with unknown dates after seven days, using the fetch timestamp", () => {
    expect(isActiveJob({ ...recent, postedAt: null, fetchedAt: older(7) }, now)).toBe(true);
    expect(isActiveJob({ ...recent, postedAt: null, fetchedAt: older(7, 1) }, now)).toBe(false);
    expect(isActiveJob({ ...recent, postedAt: "unknown", fetchedAt: "unknown" }, now)).toBe(false);
  });

  it("honors closures and deadlines even for recent jobs", () => {
    expect(isActiveJob({ ...recent, closed: true }, now)).toBe(false);
    expect(isActiveJob({ ...recent, description: "Applications are now closed." }, now)).toBe(false);
    expect(isActiveJob({ ...recent, validThrough: "2026-11-29" }, new Date("2026-11-29T21:59:59Z"))).toBe(true);
    expect(isActiveJob({ ...recent, validThrough: "2026-11-29" }, new Date("2026-11-29T22:00:00Z"))).toBe(false);
    expect(isActiveJob({ ...recent, validThrough: now.toISOString() }, now)).toBe(false);
  });

  it("reads activity and remote fields reported by the actors and preserves them in saved jobs", () => {
    const dev = sourceById("dev.bg")!;
    const url = "https://dev.bg/company/jobads/developer";
    const [closed] = mapItems(dev, [{ url, title: "Developer" }, { url, title: "Developer", changeStatus: "REMOVED" }], 2);
    expect(closed.closed).toBe(true);
    const tiger = sourceById("jobtiger.bg")!;
    const [job] = mapItems(tiger, [{
      url: "https://www.jobtiger.bg/obiavi/developer-12", title: "Developer", validThrough: "2026-11-28",
      city: "Дистанционно",
    }], 1);
    const row = rowToJob({ ...jobToRow(job, now.toISOString()), id: "job-1" })!;
    expect(row).toMatchObject({ validThrough: "2026-11-28", remote: true });
    expect(isActiveJob(row, now)).toBe(false);
    expect(isActiveJob({ ...row, validThrough: undefined }, now)).toBe(true);
  });

  it("uses the LinkedIn actor's relative date when the absolute date is absent", () => {
    const [job] = mapItems(sourceById("linkedin.com")!, [{
      jobUrl: "https://www.linkedin.com/jobs/view/developer-123456", title: "Developer", postedTime: "5 weeks ago",
      workType: "Remote",
    }], 1, now);
    expect(job).toMatchObject({ postedAt: older(35), remote: true });
    expect(isActiveJob({ ...job, fetchedAt: now.toISOString() }, now)).toBe(false);
  });

  it("filters an Apify run when saving and again when returning a cached result", async () => {
    const source = sourceById("dev.bg")!;
    const { apify, deps } = makeRunDeps([source], { now: now.toISOString() });
    const url = "https://dev.bg/company/jobads/";
    apify.plans.set(source.actor, { items: [
      { url: url + "open", title: "Open Job" },
      { url: url + "old", title: "Old Job", datePosted: older(31) },
      { url: url + "closed", title: "Closed Job", acceptingApplications: false },
    ] });
    const first = await startSearch(deps, { userId: "user-1", keyword: "developer" });
    if (!first.ok) throw new Error("Search did not start");
    const runId = first.runs[0].id;
    const results = await advanceRun(deps, { userId: "user-1", runId });
    expect(results).toMatchObject({ ok: true, run: { status: "done" }, jobs: [{ title: "Open Job" }] });

    const newer = new Date(now.getTime() + 60_000);
    const closed = source.toExternalJob({ url: url + "open", title: "Open Job", isExpired: true })!;
    await deps.store.upsertJobs([closed], newer.toISOString());
    deps.now = () => newer;
    expect(await advanceRun(deps, { userId: "user-1", runId })).toMatchObject({ ok: true, jobs: [] });
    await deps.store.upsertJobs([source.toExternalJob({ url: url + "open", title: "Open Job" })!], now.toISOString());
    expect(await advanceRun(deps, { userId: "user-1", runId })).toMatchObject({ ok: true, jobs: [] });
  });

  it("does not refresh an undated job just because an old dataset was polled late", async () => {
    const source = fakeSites().dev;
    const { apify, deps } = makeRunDeps([source], { now: now.toISOString() });
    const started = await startSearch(deps, { userId: "user-1", keyword: "developer" });
    if (!started.ok) throw new Error("Search did not start");
    const [run] = started.runs;
    apify.plans.set(source.actor, { items: [{ url: "https://dev.bg/x", title: "Old observation" }] });
    const readRun = deps.apify.getRun.bind(deps.apify);
    deps.apify.getRun = async (id) => ({ ...await readRun(id), finishedAt: older(8) });
    expect(await advanceRun(deps, { userId: "user-1", runId: run.id })).toMatchObject({ ok: true, run: { status: "done" }, jobs: [] });
  });
});
