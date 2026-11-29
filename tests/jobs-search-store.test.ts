import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleRunGet, handleSearchPost, type ApiDeps } from "@/lib/jobs/api";
import { fakeSites, makeJobsWorld } from "@/lib/jobs/fakes";
import { loadExternalJobPage } from "@/lib/jobs/job-page";
import { startLinkImport } from "@/lib/jobs/link-import";
import { NotReadyError } from "@/lib/jobs/store";

/**
 * The real store (`store-supabase.ts`) against a recording fake of the Supabase client: no database, no network.
 * These tests look at WHAT is asked: which table, which filters. That is where "a user only sees their own rows"
 * and "a re-fetch never wipes job_profile_id" are decided.
 */

type Op = [string, unknown[]];
type Call = { table: string; ops: Op[] };
const h = vi.hoisted(() => ({ calls: [] as { table: string; ops: [string, unknown[]][] }[], respond: null as unknown as (call: { table: string; ops: [string, unknown[]][] }) => Record<string, unknown> }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const call: Call = { table, ops: [] };
      h.calls.push(call);
      const builder: Record<string, unknown> = new Proxy(
        {},
        {
          get: (_target, prop: string) => {
            if (prop === "then") return (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null, count: null, ...h.respond(call) });
            return (...args: unknown[]) => {
              call.ops.push([prop, args]);
              return builder;
            };
          },
        },
      );
      return builder;
    },
  }),
}));

const { supabaseJobsStore } = await import("@/lib/jobs/store-supabase");

const has = (call: Call, method: string, ...args: unknown[]) => call.ops.some(([m, a]) => m === method && JSON.stringify(a) === JSON.stringify(args));
const last = () => h.calls.at(-1)!;

beforeEach(() => {
  h.calls.length = 0;
  h.respond = () => ({});
});

const JOB = { id: "00000000-0000-4000-8000-0000000000aa", source: "dev.bg", source_job_id: "x", url: "https://dev.bg/x", title: "T", tech_stack: ["React"], fetched_at: "2026-11-28T10:00:00Z", job_profile_id: null };
const RUN = { id: "00000000-0000-4000-8000-0000000000bb", user_id: "u1", source: "dev.bg", keyword: "k", url: null, apify_run_id: "r1", status: "done", result_ids: ["a"], error: null, started_at: "2026-11-28T10:00:00Z", finished_at: "2026-11-28T10:01:00Z" };

describe.each(["PGRST205", "42P01"])("jobs schema unavailable (%s)", (code) => {
  it.each(["external_jobs", "job_search_runs"])("degrades gracefully when %s is missing", async (table) => {
    const world = makeJobsWorld([fakeSites().dev]);
    const store = supabaseJobsStore();
    const api: ApiDeps = {
      run: { ...world.deps, store },
      siteOrigin: "https://example.test",
      ownListings: async () => [],
      ownSiteName: "OneForAll",
      loadLevels: async () => new Map(),
    };
    h.respond = (call) => {
      if (call.table === table) return { error: { code } };
      if (has(call, "maybeSingle")) {
        return { data: call.table === "job_search_runs" ? { ...RUN, result_ids: [JOB.id] } : null };
      }
      if (has(call, "contains", "result_ids", [JOB.id])) return { data: [{ id: RUN.id }] };
      return { data: [] };
    };

    const posted = await handleSearchPost({
      origin: api.siteOrigin,
      rawBody: JSON.stringify({ keyword: "developer" }),
      userId: RUN.user_id,
    }, api);
    expect(posted).toEqual({ status: 503, body: { error: "not-ready", own: [] } });
    expect(await handleRunGet({ id: RUN.id, userId: RUN.user_id }, api))
      .toEqual({ status: 503, body: { error: "not-ready" } });
    expect(await startLinkImport(api.run, {
      userId: RUN.user_id,
      rawLink: "https://dev.bg/company/example/jobads/developer",
    })).toEqual({ ok: false, reason: "not-ready" });
    expect(await loadExternalJobPage({ ...world.page, store }, { userId: RUN.user_id, jobId: JOB.id }))
      .toEqual({ ok: false, reason: "not-ready" });
    expect(world.apify.started).toEqual([]);
  });
});

describe("who can see what", () => {
  it("userCanSeeJob asks only about THIS user's own runs and the job's id", async () => {
    h.respond = () => ({ data: [{ id: "run" }] });
    expect(await supabaseJobsStore().userCanSeeJob("u1", JOB.id)).toBe(true);
    const call = last();
    expect(call.table).toBe("job_search_runs");
    expect(has(call, "eq", "user_id", "u1")).toBe(true);
    expect(has(call, "contains", "result_ids", [JOB.id])).toBe(true);
  });

  it("userCanSeeJob is false when no run of the user holds the job", async () => {
    h.respond = () => ({ data: [] });
    expect(await supabaseJobsStore().userCanSeeJob("u1", JOB.id)).toBe(false);
  });

  it("a user's search count and link count only look at that user's rows", async () => {
    h.respond = () => ({ data: [{ started_at: "2026-11-28T10:00:00Z" }, { started_at: null }], count: 4 });
    const store = supabaseJobsStore();
    expect(await store.searchStartTimes("u1", "2026-11-27T10:00:00Z")).toEqual(["2026-11-28T10:00:00Z"]);
    expect(has(last(), "eq", "user_id", "u1")).toBe(true);
    expect(has(last(), "not", "keyword", "is", null)).toBe(true);
    expect(await store.countLinkRuns("u1", "2026-11-27T10:00:00Z")).toBe(4);
    expect(has(last(), "eq", "user_id", "u1")).toBe(true);
    expect(has(last(), "not", "apify_run_id", "is", null)).toBe(true); // a cached link costs nothing and does not count
  });

  it("the shared cache lookup is deliberately across all users, and only for finished runs of the same site and keyword", async () => {
    h.respond = () => ({ data: [RUN] });
    const run = await supabaseJobsStore().findDoneRun("dev.bg", "k", "2026-11-28T05:00:00Z");
    expect(run).toMatchObject({ id: RUN.id, userId: "u1", resultIds: ["a"] });
    const call = last();
    expect(call.ops.some(([m, a]) => m === "eq" && a[0] === "user_id")).toBe(false);
    expect(has(call, "eq", "source", "dev.bg")).toBe(true);
    expect(has(call, "eq", "keyword", "k")).toBe(true);
    expect(has(call, "eq", "status", "done")).toBe(true);
    expect(has(call, "gte", "finished_at", "2026-11-28T05:00:00Z")).toBe(true);
  });

  it("the earlier read of a pasted link is looked up by that exact link, for finished runs only, across all users", async () => {
    h.respond = () => ({ data: [{ ...RUN, keyword: null, url: "https://dev.bg/x" }] });
    const run = await supabaseJobsStore().findDoneLinkRun("https://dev.bg/x", "2026-11-27T10:00:00Z");
    expect(run).toMatchObject({ id: RUN.id, url: "https://dev.bg/x", resultIds: ["a"] });
    const call = last();
    expect(call.table).toBe("job_search_runs");
    expect(has(call, "eq", "url", "https://dev.bg/x")).toBe(true);
    expect(has(call, "eq", "status", "done")).toBe(true);
    expect(has(call, "gte", "finished_at", "2026-11-27T10:00:00Z")).toBe(true);
    expect(call.ops.some(([m, a]) => m === "eq" && a[0] === "user_id")).toBe(false);
  });
});

describe("writing", () => {
  it("upserts ads by link, once per link, without job_profile_id, and maps ids back by link", async () => {
    h.respond = () => ({ data: [{ id: "id-b", url: "https://dev.bg/b" }, { id: "id-a", url: "https://dev.bg/a" }] }); // not in request order
    const base = { source: "dev.bg" as const, sourceJobId: "1", title: "T", company: null, city: null, salaryText: null, postedAt: null, description: null, techStack: [] };
    const saved = await supabaseJobsStore().upsertJobs(
      [
        { ...base, url: "https://dev.bg/a" },
        { ...base, url: "https://dev.bg/a", title: "duplicate" },
        { ...base, url: "https://dev.bg/b" },
      ],
      "2026-11-28T10:00:00.000Z",
    );
    expect(saved).toEqual([{ id: "id-b", url: "https://dev.bg/b" }, { id: "id-a", url: "https://dev.bg/a" }]);
    const call = last();
    expect(call.table).toBe("external_jobs");
    const upsert = call.ops.find(([m]) => m === "upsert")!;
    const rows = upsert[1][0] as Record<string, unknown>[];
    expect(rows.map((r) => r.url)).toEqual(["https://dev.bg/a", "https://dev.bg/b"]); // the duplicate is gone
    expect(rows.every((r) => !("job_profile_id" in r))).toBe(true);
    expect(rows.every((r) => r.fetched_at === "2026-11-28T10:00:00.000Z")).toBe(true);
    expect(upsert[1][1]).toEqual({ onConflict: "url" });
  });

  it("keeps using the old jobs schema until the availability column exists", async () => {
    h.respond = (call) => {
      const rows = call.ops.find(([op]) => op === "upsert")?.[1][0] as Record<string, unknown>[];
      if ("availability" in rows[0]) return { error: { code: "PGRST204" } };
      return { data: rows.map(row => ({ id: "stored", url: row.url })) };
    };
    const job = { source: "dev.bg", sourceJobId: "1", title: "T", company: null, city: "Sofia",
      salaryText: null, postedAt: null, description: null, techStack: [] };
    expect(await supabaseJobsStore().upsertJobs([
      { ...job, url: "https://dev.bg/open", remote: true },
      { ...job, url: "https://dev.bg/closed", closed: true },
      { ...job, url: "https://dev.bg/deadline", validThrough: "2026-11-30" },
    ], "2026-11-28T10:00:00.000Z")).toEqual([{ id: "stored", url: "https://dev.bg/open" }]);
    expect(h.calls).toHaveLength(2);
    expect(last().ops[0][1][0]).toMatchObject([{ url: "https://dev.bg/open", city: "Sofia · Remote" }]);
  });

  it("sends nothing for an empty batch", async () => {
    expect(await supabaseJobsStore().upsertJobs([], "2026-11-28T10:00:00.000Z")).toEqual([]);
    expect(h.calls).toHaveLength(0);
  });

  it("a slow poll can only finish a run that is still running", async () => {
    const store = supabaseJobsStore();
    await store.updateRun("run-id", { status: "failed", error: "timeout" }, true);
    expect(has(last(), "eq", "status", "running")).toBe(true);
    expect(has(last(), "update", { status: "failed", error: "timeout" })).toBe(true);
    await store.updateRun("run-id", { apifyRunId: "r9" }, false);
    expect(has(last(), "eq", "status", "running")).toBe(false);
    expect(has(last(), "update", { apify_run_id: "r9" })).toBe(true);
  });

  it("inserts a run with the column names of the plan", async () => {
    h.respond = () => ({ data: RUN });
    const row = await supabaseJobsStore().insertRun({ userId: "u1", source: "dev.bg", keyword: "k", url: null, apifyRunId: null, status: "running", resultIds: [], error: null, startedAt: "t", finishedAt: null });
    expect(row.id).toBe(RUN.id);
    const insert = last().ops.find(([m]) => m === "insert")!;
    expect(Object.keys(insert[1][0] as object).sort()).toEqual(["apify_run_id", "error", "finished_at", "keyword", "result_ids", "source", "started_at", "status", "url", "user_id"]);
  });

  it("links a profile to a job, and deletes old ads by their fetch time", async () => {
    const store = supabaseJobsStore();
    await store.setJobProfileId(JOB.id, "p1");
    expect(has(last(), "update", { job_profile_id: "p1" })).toBe(true);
    expect(has(last(), "eq", "id", JOB.id)).toBe(true);
    await store.deleteJobsFetchedBefore("2026-10-29T00:00:00Z");
    expect(last().table).toBe("external_jobs");
    expect(has(last(), "lt", "fetched_at", "2026-10-29T00:00:00Z")).toBe(true);
  });
});

describe("reading ads", () => {
  it("returns ads in the order asked, skips ids that are gone, and asks for at most 100", async () => {
    h.respond = () => ({ data: [{ ...JOB, id: "b", url: "https://dev.bg/b" }, { ...JOB, id: "a", url: "https://dev.bg/a" }] });
    const jobs = await supabaseJobsStore().getJobsByIds(["a", "gone", "b"]);
    expect(jobs.map((j) => j.id)).toEqual(["a", "b"]);
    const ids = Array.from({ length: 300 }, (_, i) => `id${i}`);
    await supabaseJobsStore().getJobsByIds(ids);
    const inOp = last().ops.find(([m]) => m === "in")!;
    expect((inOp[1][1] as string[]).length).toBe(100);
    h.calls.length = 0;
    expect(await supabaseJobsStore().getJobsByIds([])).toEqual([]);
    expect(h.calls).toHaveLength(0);
  });

  it("reads a run and a job by link", async () => {
    h.respond = (call) => ({ data: call.table === "external_jobs" ? JOB : RUN });
    const store = supabaseJobsStore();
    expect((await store.getRun(RUN.id))?.id).toBe(RUN.id);
    expect((await store.getJobByUrl("https://dev.bg/x"))?.url).toBe("https://dev.bg/x");
    expect(has(last(), "eq", "url", "https://dev.bg/x")).toBe(true);
  });
});

describe("errors", () => {
  it("a missing table or column becomes NotReadyError, so the feature shows 'not ready' instead of crashing", async () => {
    for (const code of ["PGRST205", "42P01", "42703"]) {
      h.respond = () => ({ error: { code } });
      await expect(supabaseJobsStore().searchStartTimes("u1", "x")).rejects.toBeInstanceOf(NotReadyError);
      await expect(supabaseJobsStore().userCanSeeJob("u1", "x")).rejects.toBeInstanceOf(NotReadyError);
    }
  });

  it("any other database error is a plain error that carries only the code, never the message or the data sent", async () => {
    h.respond = () => ({ error: { code: "XX000", message: "duplicate key value violates unique constraint ... (user-secret@example.com)" } });
    const err = await supabaseJobsStore().insertRun({ userId: "u1", source: "dev.bg", keyword: "k", url: null, apifyRunId: null, status: "running", resultIds: [], error: null, startedAt: "t", finishedAt: null }).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(NotReadyError);
    expect(err.message).toContain("XX000");
    expect(err.message).not.toContain("user-secret");
  });
});
