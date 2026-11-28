import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyProfileFacts } from "@/lib/linkedin/facts-types";

vi.mock("server-only", () => ({}));

type Op = { table: string; op: string; payload?: unknown; filters: [string, string, unknown][]; select?: string; selectOptions?: unknown; single?: boolean };
type Result = { data?: unknown; error?: { code: string } | null; count?: number | null };

const state = vi.hoisted(() => ({
  ops: [] as Op[],
  /** result per "table.op", consumed in order; the default is success */
  results: {} as Record<string, Result[]>,
  evidence: vi.fn(),
  moderation: vi.fn(),
  sync: vi.fn(),
  quota: vi.fn(),
  readLast: vi.fn(),
  adminThrows: false,
}));

/** A query builder that records what was asked and answers from `state.results`. Every step is chainable and awaitable. */
function client(tag = "user"): SupabaseClient {
  const from = (table: string) => {
    const start = (op: string, payload?: unknown) => {
      const entry: Op = { table, op, payload, filters: [] };
      state.ops.push(entry);
      const chain: Record<string, unknown> = {
        eq: (c: string, v: unknown) => (entry.filters.push([c, "eq", v]), chain),
        lt: (c: string, v: unknown) => (entry.filters.push([c, "lt", v]), chain),
        gte: (c: string, v: unknown) => (entry.filters.push([c, "gte", v]), chain),
        select: (cols: string, options?: unknown) => ((entry.select = cols), (entry.selectOptions = options), chain),
        single: () => ((entry.single = true), chain),
        then: (resolve: (r: Result) => unknown) => {
          const result = state.results[`${table}.${op}`]?.shift() ?? { data: [{ id: "x" }], error: null };
          // .single() answers with the one row, not a list
          return resolve(entry.single && Array.isArray(result.data) ? { ...result, data: result.data[0] ?? null } : result);
        },
      };
      return chain;
    };
    return {
      insert: (p: unknown) => start("insert", p),
      update: (p: unknown) => start("update", p),
      delete: () => start("delete"),
      select: (cols: string, options?: unknown) => {
        const chain = start("select") as Record<string, unknown>;
        return (chain.select as (c: string, o?: unknown) => unknown)(cols, options);
      },
    };
  };
  const rpc = async () => ({ data: null, error: { code: "PGRST202" } });
  return { tag, from, rpc } as unknown as SupabaseClient;
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    if (state.adminThrows) throw new Error("no service role key");
    return client("admin");
  },
}));
vi.mock("@/lib/linkedin/facts", () => ({ readLastImport: state.readLast }));
vi.mock("@/lib/compat/evidence", () => ({ replaceSkillEvidence: state.evidence }));
vi.mock("@/lib/moderation", () => ({ moderationError: state.moderation }));
vi.mock("@/lib/skills", () => ({ syncProfileSkills: state.sync }));
vi.mock("@/lib/ai/usage", () => ({ takeAiQuota: state.quota }));
vi.mock("@/lib/linkedin/pdf-read", () => ({ readPdfFacts: vi.fn() }));

import { PDF_QUOTA_ROUTE, createImportDeps } from "@/lib/linkedin/deps";
import { SCRAPE_ROUTE } from "@/lib/linkedin/limits";

const record = { url: "https://www.linkedin.com/in/ivan-test", raw: { a: 1 }, facts: emptyProfileFacts(), fetchedAt: "2026-11-28T12:00:00.000Z" };
const t = { ai: { quota: "q" } } as never;
const deps = () => createImportDeps(client(), t);
const ops = (table: string, op: string) => state.ops.filter((o) => o.table === table && o.op === op);

beforeEach(() => {
  state.ops.length = 0;
  for (const k of Object.keys(state.results)) delete state.results[k];
  state.evidence.mockReset();
  state.moderation.mockReset();
  state.sync.mockReset();
  state.quota.mockReset();
  state.readLast.mockReset();
  state.adminThrows = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the daily limit reads with the service role", () => {
  it("looks up the last import with the admin client, for the session's user, so a missing SELECT policy cannot hide it", async () => {
    state.readLast.mockResolvedValue({ state: "ok", fetchedAt: "2026-11-28T10:00:00Z", entries: 5 });
    const userClient = client("user");
    expect(await createImportDeps(userClient, t).lastImport("user-1")).toEqual({ state: "ok", fetchedAt: "2026-11-28T10:00:00Z", entries: 5 });
    const [usedClient, userId] = state.readLast.mock.calls[0];
    expect((usedClient as unknown as { tag: string }).tag).toBe("admin");
    expect(userId).toBe("user-1");
  });
});

describe("save (service role)", () => {
  it("inserts the row for the given user, then tidies older rows of that user only", async () => {
    expect(await deps().save("user-1", record)).toBe("ok");
    const [insert] = ops("linkedin_imports", "insert");
    expect(insert.payload).toEqual({ user_id: "user-1", url: record.url, raw: record.raw, facts: record.facts, fetched_at: record.fetchedAt });
    const [cleanup] = ops("linkedin_imports", "delete");
    expect(cleanup.filters).toEqual([["user_id", "eq", "user-1"], ["fetched_at", "lt", record.fetchedAt]]);
  });

  it("stores a URL-less PDF import using the nullable linkedin_imports.url column", async () => {
    expect(await deps().save("user-1", { ...record, url: "" })).toBe("ok");
    expect(ops("linkedin_imports", "insert")[0].payload).toEqual({
      user_id: "user-1",
      url: null,
      raw: record.raw,
      facts: record.facts,
      fetched_at: record.fetchedAt,
    });
  });

  it("answers 'not ready' for a missing table, with no other write", async () => {
    for (const code of ["PGRST205", "42P01"]) {
      state.ops.length = 0;
      state.results["linkedin_imports.insert"] = [{ error: { code } }];
      expect(await deps().save("user-1", record)).toBe("not-ready");
      expect(state.ops).toHaveLength(1);
    }
  });

  it("replaces the row when the table has one row per user (unique violation)", async () => {
    state.results["linkedin_imports.insert"] = [{ error: { code: "23505" } }];
    expect(await deps().save("user-1", record)).toBe("ok");
    const [update] = ops("linkedin_imports", "update");
    expect(update.payload).toEqual({ url: record.url, raw: record.raw, facts: record.facts, fetched_at: record.fetchedAt });
    expect(update.filters).toEqual([["user_id", "eq", "user-1"]]);
  });

  it("answers 'error' for anything else and logs only the error code", async () => {
    state.results["linkedin_imports.insert"] = [{ error: { code: "XX000" } }];
    expect(await deps().save("user-1", record)).toBe("error");
    state.results["linkedin_imports.insert"] = [{ error: { code: "23505" } }];
    state.results["linkedin_imports.update"] = [{ error: { code: "XX001" } }];
    expect(await deps().save("user-1", record)).toBe("error");
    expect(JSON.stringify((console.error as ReturnType<typeof vi.fn>).mock.calls)).not.toMatch(/ivan-test/);
  });
});

describe("writing the profile fields (the user's own client)", () => {
  it("guards the text fields so what was typed meanwhile is not overwritten, and reports only what was written", async () => {
    state.results["profiles.update"] = [{ data: [{ id: "user-1" }] }, { data: [] }]; // headline written; city was filled by the user meanwhile
    const written = await deps().writeProfileFields("user-1", { headline: "Dev", city: "Sofia" });
    expect(written).toEqual(["headline"]);
    const [headline, city] = ops("profiles", "update");
    expect(headline.payload).toEqual({ headline: "Dev" });
    expect(headline.filters).toEqual([["id", "eq", "user-1"], ["headline", "eq", ""]]);
    expect(city.filters).toEqual([["id", "eq", "user-1"], ["city", "eq", ""]]);
    expect(state.sync).not.toHaveBeenCalled(); // skills were not touched
  });

  it("writes declared skills for the user only while the list is still empty, and refreshes profiles.skills", async () => {
    expect(await deps().writeProfileFields("user-1", { declared_skills: ["React", "CSS"] })).toEqual(["skills"]);
    const [update] = ops("profiles", "update");
    expect(update.payload).toEqual({ declared_skills: ["React", "CSS"] });
    // the guard is part of the UPDATE: what the user saved while moderation ran is not overwritten
    expect(update.filters).toEqual([["id", "eq", "user-1"], ["declared_skills", "eq", "{}"]]);
    expect(update.select).toBe("id");
    expect(state.sync).toHaveBeenCalledWith(expect.anything(), "user-1");
  });

  it("leaves the skills alone, and does not refresh profiles.skills, when the user saved some meanwhile (no row matched)", async () => {
    state.results["profiles.update"] = [{ data: [] }];
    expect(await deps().writeProfileFields("user-1", { declared_skills: ["React"] })).toEqual([]);
    expect(state.sync).not.toHaveBeenCalled();
    state.results["profiles.update"] = [{ data: null, error: { code: "XX000" } }];
    expect(await deps().writeProfileFields("user-1", { declared_skills: ["React"] })).toEqual([]);
    expect(state.sync).not.toHaveBeenCalled();
  });

  it("writes nothing for an empty fill and drops a field whose write failed", async () => {
    expect(await deps().writeProfileFields("user-1", {})).toEqual([]);
    expect(state.ops).toHaveLength(0);
    state.results["profiles.update"] = [{ data: null, error: { code: "XX000" } }];
    expect(await deps().writeProfileFields("user-1", { headline: "Dev" })).toEqual([]);
  });
});

describe("takeScrapeAttempt: every paid scrape is recorded before the actor runs", () => {
  const NOW = new Date("2026-11-28T12:00:00.000Z");
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubEnv("APIFY_TOKEN", "test-token");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const inserted = { data: [{ id: 77 }] };

  it("inserts the attempt first, then counts this user's attempts of the last 24 hours, with the service role", async () => {
    state.results["ai_usage.select"] = [{ count: 1, data: null, error: null }];
    state.results["ai_usage.insert"] = [inserted];
    expect(await deps().takeScrapeAttempt("user-1")).toEqual({ ok: true });
    expect(state.ops.map((o) => `${o.table}.${o.op}`)).toEqual(["ai_usage.insert", "ai_usage.select"]); // insert first, count second
    const [insert] = ops("ai_usage", "insert");
    expect(insert.payload).toEqual({ user_id: "user-1", route: "linkedin_url" });
    const [count] = ops("ai_usage", "select");
    expect(count.selectOptions).toEqual({ count: "exact", head: true });
    expect(count.filters).toEqual([
      ["user_id", "eq", "user-1"],
      ["route", "eq", "linkedin_url"],
      ["called_at", "gte", new Date(NOW.getTime() - 24 * 3_600_000).toISOString()],
    ]);
  });

  it("allows exactly 3 attempts in 24 hours (the new one included) and refuses the fourth, taking its own row back", async () => {
    for (const count of [1, 2, 3]) {
      state.ops.length = 0;
      state.results["ai_usage.select"] = [{ count, data: null, error: null }];
      expect(await deps().takeScrapeAttempt("user-1"), `attempt ${count}`).toEqual({ ok: true });
      expect(ops("ai_usage", "delete")).toHaveLength(0);
    }
    state.ops.length = 0;
    state.results["ai_usage.insert"] = [inserted];
    state.results["ai_usage.select"] = [{ count: 4, data: null, error: null }];
    expect(await deps().takeScrapeAttempt("user-1")).toEqual({ ok: false, reason: "limit" });
    const [giveBack] = ops("ai_usage", "delete");
    expect(giveBack.filters).toEqual([["id", "eq", 77], ["user_id", "eq", "user-1"]]); // only its own row, of this user
  });

  it("fails CLOSED: when the attempt cannot be written or counted the paid actor must not run", async () => {
    state.results["ai_usage.insert"] = [{ data: null, error: { code: "XX000" } }];
    expect(await deps().takeScrapeAttempt("user-1")).toEqual({ ok: false, reason: "error" });
    expect(ops("ai_usage", "select")).toHaveLength(0);

    state.ops.length = 0;
    state.results["ai_usage.insert"] = [inserted];
    state.results["ai_usage.select"] = [{ count: null, data: null, error: { code: "XX000" } }];
    expect(await deps().takeScrapeAttempt("user-1")).toEqual({ ok: false, reason: "error" });
    expect(ops("ai_usage", "delete")).toHaveLength(1); // the row it wrote does not stay and eat an attempt

    state.ops.length = 0;
    state.results["ai_usage.insert"] = [inserted];
    state.results["ai_usage.select"] = [{ count: null, data: null, error: null }]; // no count at all
    expect(await deps().takeScrapeAttempt("user-1")).toEqual({ ok: false, reason: "error" });
  });

  it("answers 'not ready' for a missing table and 'error' when the database client throws", async () => {
    state.results["ai_usage.insert"] = [{ data: null, error: { code: "42P01" } }];
    expect(await deps().takeScrapeAttempt("user-1")).toEqual({ ok: false, reason: "not-ready" });
    state.adminThrows = true;
    expect(await deps().takeScrapeAttempt("user-1")).toEqual({ ok: false, reason: "error" });
    expect(JSON.stringify((console.error as ReturnType<typeof vi.fn>).mock.calls)).toBe(JSON.stringify([["linkedin attempt failed:", "Error"]]));
  });

  it("does not start (and uses up no attempt) when there is no Apify token", async () => {
    vi.stubEnv("APIFY_TOKEN", "");
    expect(await deps().takeScrapeAttempt("user-1")).toEqual({ ok: false, reason: "not-configured" });
    expect(state.ops).toHaveLength(0);
  });

  it("logs only error codes, and the route fits the 20 characters of ai_usage.route", async () => {
    state.results["ai_usage.insert"] = [{ data: null, error: { code: "XX000" } }];
    await deps().takeScrapeAttempt("user-1");
    expect(JSON.stringify((console.error as ReturnType<typeof vi.fn>).mock.calls)).toBe(JSON.stringify([["linkedin attempt insert failed:", "XX000"]]));
    expect(SCRAPE_ROUTE).toBe("linkedin_url");
    expect(SCRAPE_ROUTE.length).toBeLessThanOrEqual(20);
  });
});

describe("the rest of the data layer", () => {
  it("moderation: blocked when the check returns a message, allowed when it returns null", async () => {
    state.moderation.mockResolvedValueOnce("blocked").mockResolvedValueOnce(null);
    expect(await deps().isBlocked(["a"])).toBe(true);
    expect(await deps().isBlocked(["b"])).toBe(false);
    expect(state.moderation).toHaveBeenNthCalledWith(1, t, ["a"]);
  });

  it("evidence is replaced for the linkedin source, and the result is mapped", async () => {
    state.evidence.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, notReady: true }).mockResolvedValueOnce({ ok: false, notReady: false });
    const items = [{ skill: "react", level: 60, source: "linkedin", refId: null }] as never;
    expect(await deps().replaceEvidence("user-1", items)).toBe("ok");
    expect(await deps().replaceEvidence("user-1", items)).toBe("not-ready");
    expect(await deps().replaceEvidence("user-1", items)).toBe("error");
    expect(state.evidence).toHaveBeenCalledWith("user-1", "linkedin", items);
  });

  it("the AI quota uses its own short route name", async () => {
    state.quota.mockResolvedValue({ ok: true });
    await deps().takeQuota("user-1");
    expect(PDF_QUOTA_ROUTE).toBe("linkedin_pdf");
    expect(PDF_QUOTA_ROUTE.length).toBeLessThanOrEqual(20);
    expect(state.quota).toHaveBeenCalledWith(expect.anything(), "user-1", "linkedin_pdf", t);
  });
});
