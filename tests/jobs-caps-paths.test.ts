import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSites, makeRunDeps } from "@/lib/jobs/fakes";
import { startLinkImport } from "@/lib/jobs/link-import";
import { startSearch } from "@/lib/jobs/search";
import { supabaseJobsStore } from "@/lib/jobs/store-supabase";
import { createImportDeps } from "@/lib/linkedin/deps";
import { runUrlImport } from "@/lib/linkedin/import-flow";

type Query = { table: string; steps: Map<string, unknown[]> };
type RawRow = Record<string, unknown>;
const h = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), fetchProfile: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: h.rpc, from: h.from }) }));
vi.mock("@/lib/linkedin/facts", () => ({ readLastImport: async () => ({ state: "ok", fetchedAt: null }) }));
vi.mock("@/lib/linkedin/fetch-profile", () => ({ fetchLinkedInProfile: h.fetchProfile }));
vi.mock("@/lib/linkedin/pdf-read", () => ({ readPdfFacts: vi.fn() }));
vi.mock("@/lib/compat/evidence", () => ({ replaceSkillEvidence: vi.fn() }));
vi.mock("@/lib/moderation", () => ({ moderationError: vi.fn() }));
vi.mock("@/lib/skills", () => ({ syncProfileSkills: vi.fn() }));
vi.mock("@/lib/ai/usage", () => ({ takeAiQuota: vi.fn() }));

const USER = "00000000-0000-4000-8000-000000000001";
const LINK = "https://dev.bg/company/example/jobads/developer";
const NOW = "2026-11-28T10:00:00.000Z";
const { dev, tiger } = fakeSites();
const queries: Query[] = [];
const runs: RawRow[] = [];
let cached: RawRow | null;
let aiUsageCount: number;

function respond({ table, steps }: Query) {
  if (table === "ai_usage") {
    if (steps.has("insert")) return { data: { id: 1 } };
    return { count: aiUsageCount };
  }
  if (table === "external_jobs") return { count: 2 };
  const [columns] = steps.get("select") ?? [];
  if (steps.has("insert")) {
    const row = { ...(steps.get("insert")?.[0] as RawRow), id: `00000000-0000-4000-8000-${String(runs.length + 10).padStart(12, "0")}` };
    runs.push(row);
    return { data: row };
  }
  if (columns === "id, apify_run_id, started_at, status") return { data: runs };
  if (columns === "id, started_at") return { data: runs.filter((row) => row.url !== null) };
  if (columns === "started_at") return { data: runs.filter((row) => row.keyword !== null) };
  if (columns === "*" && cached && steps.get("eq")?.[1] === "done" && steps.get("gte")?.[0] === "finished_at") return { data: [cached] };
  return { data: [] };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APIFY_MAX_RUNS_PER_DAY", "8");
  vi.stubEnv("APIFY_TOKEN", "fixture-token");
  vi.spyOn(console, "error").mockImplementation(() => {});
  queries.length = 0;
  runs.length = 0;
  cached = null;
  aiUsageCount = 1;
  h.fetchProfile.mockResolvedValue([]);
  h.from.mockImplementation((table: string) => {
    const query: Query = { table, steps: new Map() };
    queries.push(query);
    const builder = new Proxy({}, {
      get: (_, name: string) => name === "then"
        ? (resolve: (value: unknown) => void) => resolve(respond(query))
        : (...args: unknown[]) => {
            query.steps.set(name, args);
            return builder;
          },
    });
    return builder;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function decision(allowed: boolean, starts: number, reason: "busy" | "limit" | null = null) {
  h.rpc.mockResolvedValue({ data: [{ allowed, starts, reason }], error: null });
}

function world(sources = [dev]) {
  const { deps, apify } = makeRunDeps(sources, { maxRunsPerDay: 8, now: NOW });
  return { deps: { ...deps, store: supabaseJobsStore() }, apify };
}

const search = (deps: ReturnType<typeof world>["deps"]) => startSearch(deps, { userId: USER, keyword: "developer" });
const link = (deps: ReturnType<typeof world>["deps"]) => startLinkImport(deps, { userId: USER, rawLink: LINK });
const profile = () => runUrlImport(createImportDeps({} as SupabaseClient, {} as never), USER, "https://www.linkedin.com/in/example");

function expectCapRequest(kind: string, personal: number, runs: number, hasCache = false) {
  expect(h.rpc).toHaveBeenCalledExactlyOnceWith("take_apify_run", {
    p_user: USER, p_kind: kind, p_per_user_day: personal, p_global_day: 8, p_run_count: runs, p_has_cached_results: hasCache,
  });
}

describe("atomic cap at the Apify entry points", () => {
  it("reserves all sites together, starts only those that fit and preserves source order", async () => {
    decision(true, 1);
    const { deps, apify } = world([dev, tiger]);
    expect(await search(deps)).toMatchObject({ ok: true, runs: [
      { source: dev.id, status: "running" }, { source: tiger.id, status: "failed", error: "capped" },
    ] });
    expectCapRequest("job-search", 10, 2);
    expect(apify.started.map(({ actor }) => actor)).toEqual([dev.actor]);
  });

  it.each(["limit", "busy"] as const)("keeps the existing %s outcome for search and link import", async (reason) => {
    decision(false, 0, reason);
    const searchWorld = world();
    expect(await search(searchWorld.deps)).toEqual({ ok: false, reason });
    expectCapRequest("job-search", 10, 1);
    expect(searchWorld.apify.started).toEqual([]);

    h.rpc.mockClear();
    const linkWorld = world();
    expect(await link(linkWorld.deps)).toEqual({ ok: false, reason });
    expectCapRequest("job-link", 20, 1);
    expect(linkWorld.apify.started).toEqual([]);
  });

  it("preserves a cached search at the global cap", async () => {
    cached = {
      id: USER, user_id: USER, source: dev.id, keyword: "developer", url: null, apify_run_id: "cached-id",
      started_at: NOW, finished_at: NOW, status: "done", result_ids: [], error: null,
    };
    decision(true, 0);
    const { deps, apify } = world();
    expect(await search(deps)).toMatchObject({ ok: true, runs: [{ status: "done" }] });
    expectCapRequest("job-search", 10, 0, true);
    expect(apify.started).toEqual([]);
  });

  it("starts an allowed link import", async () => {
    decision(true, 1);
    const { deps, apify } = world();
    expect(await link(deps)).toMatchObject({ ok: true, kind: "polling" });
    expectCapRequest("job-link", 20, 1);
    expect(apify.started).toHaveLength(1);
  });

  it("preserves LinkedIn's three-attempt allowance and honors both denials before calling the actor", async () => {
    decision(false, 0, "limit");
    expect(await profile()).toEqual({ ok: false, reason: "attempts" });
    expectCapRequest("linkedin-profile", 3, 1);
    decision(false, 0, "busy");
    expect(await profile()).toEqual({ ok: false, reason: "capped" });
    expect(h.fetchProfile).not.toHaveBeenCalled();
    decision(true, 1);
    expect(await profile()).toEqual({ ok: false, reason: "empty" });
    expect(h.fetchProfile).toHaveBeenCalledExactlyOnceWith("example");
    expect(queries.filter(({ table }) => table === "ai_usage")).toEqual([]);
  });

  it.each(["PGRST202", "42883", "PGRST205", "42P01"])("keeps the legacy limits for all three paths on %s", async (code) => {
    h.rpc.mockResolvedValue({ data: null, error: { code } });
    const searchWorld = world();
    expect(await search(searchWorld.deps)).toMatchObject({ ok: true });
    expect(searchWorld.apify.started).toHaveLength(1);
    expect(queries.filter(({ steps }) => steps.get("select")?.[0] === "started_at")).toHaveLength(2);

    const linkWorld = world();
    expect(await link(linkWorld.deps)).toMatchObject({ ok: true, kind: "polling" });
    expect(linkWorld.apify.started).toHaveLength(1);
    expect(queries.filter(({ steps }) => steps.get("select")?.[0] === "id, started_at")).toHaveLength(2);
    expect(queries.filter(({ steps }) => steps.get("select")?.[0] === "id, apify_run_id, started_at, status")).toHaveLength(2);

    aiUsageCount = 4;
    expect(await profile()).toEqual({ ok: false, reason: "attempts" });
    expect(h.fetchProfile).not.toHaveBeenCalled();
    aiUsageCount = 3;
    expect(await profile()).toEqual({ ok: false, reason: "empty" });
    expect(h.fetchProfile).toHaveBeenCalledOnce();
  });

  it.each([{ code: "42501" }, { code: "42703" }, null])("fails closed for unrelated errors or malformed replies (%s)", async (error) => {
    h.rpc.mockResolvedValue({ data: null, error });
    const searchWorld = world();
    const linkWorld = world();
    expect(await search(searchWorld.deps)).toEqual({ ok: false, reason: "error" });
    expect(await link(linkWorld.deps)).toEqual({ ok: false, reason: "error" });
    expect(await profile()).toEqual({ ok: false, reason: "check-failed" });
    expect(searchWorld.apify.started).toEqual([]);
    expect(linkWorld.apify.started).toEqual([]);
    expect(h.fetchProfile).not.toHaveBeenCalled();
    expect(queries.filter(({ table }) => table === "ai_usage")).toEqual([]);
    expect(queries.filter(({ steps }) => steps.get("select")?.[0] === "id, apify_run_id, started_at, status")).toEqual([]);
  });

  it("asks the store for the exact delete count without retrieving ads", async () => {
    expect(await supabaseJobsStore().deleteJobsFetchedBefore(NOW)).toBe(2);
    expect(queries).toEqual([{ table: "external_jobs", steps: new Map<string, unknown[]>([
      ["delete", [{ count: "exact" }]], ["lt", ["fetched_at", NOW]],
    ]) }]);
  });
});
