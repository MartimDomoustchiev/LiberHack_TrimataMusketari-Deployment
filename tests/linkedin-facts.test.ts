import { readFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { emptyProfileFacts } from "@/lib/compat/contracts-shim";
import { getProfileFacts, loadImportSummary, readLastImport } from "@/lib/linkedin/facts";
import { factsFromActorItems } from "@/lib/linkedin/parse";

const fixtureFacts = factsFromActorItems(JSON.parse(readFileSync(new URL("./fixtures/v3/linkedin-profile.json", import.meta.url), "utf8")));
const NOW = new Date("2026-11-28T12:00:00Z");

type Row = { user_id: string; facts: unknown; fetched_at: string | null; raw?: unknown };

/** A tiny in-memory stand-in for the Supabase query builder: it really filters rows by `eq`, like the database would. */
function fakeClient(rows: Row[], opts: { error?: { code: string } | null; throws?: boolean } = {}) {
  const calls: { table?: string; select?: string; eq: [string, unknown][] } = { eq: [] };
  const client = {
    from(table: string) {
      calls.table = table;
      calls.eq = []; // each query starts with no filters
      let selected: string[] = [];
      let order: { column: string; ascending: boolean } | null = null;
      const q = {
        select(columns: string) {
          calls.select = columns;
          selected = columns.split(",").map((c) => c.trim());
          return q;
        },
        eq(column: string, value: unknown) {
          calls.eq.push([column, value]);
          return q;
        },
        order(column: string, o: { ascending: boolean }) {
          order = { column, ascending: o.ascending };
          return q;
        },
        async limit(n: number) {
          if (opts.throws) throw new Error("network");
          if (opts.error) return { data: null, error: opts.error };
          let out = rows.filter((r) => calls.eq.every(([c, v]) => (r as Record<string, unknown>)[c] === v));
          if (order) out = [...out].sort((a, b) => String((b as never)[order!.column]).localeCompare(String((a as never)[order!.column])) * (order!.ascending ? -1 : 1));
          const picked = out.slice(0, n).map((r) => Object.fromEntries(selected.map((c) => [c, (r as Record<string, unknown>)[c]])));
          return { data: picked, error: null };
        },
      };
      return q;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const mine = (over: Partial<Row> = {}): Row => ({ user_id: "me", facts: fixtureFacts, fetched_at: "2026-11-27T12:00:00Z", ...over });

describe("getProfileFacts", () => {
  it("returns the validated facts of the user's own newest import", async () => {
    const { client, calls } = fakeClient([mine({ facts: { ...fixtureFacts, headline: "older" }, fetched_at: "2026-10-01T00:00:00Z" }), mine()]);
    expect(await getProfileFacts(client, "me")).toEqual(fixtureFacts);
    expect(calls.table).toBe("linkedin_imports");
    expect(calls.eq).toContainEqual(["user_id", "me"]); // always filtered by the user, not left to RLS alone
  });

  it("never selects the raw column", async () => {
    const { client, calls } = fakeClient([mine({ raw: { secret: 1 } })]);
    await getProfileFacts(client, "me");
    expect(calls.select).toBe("facts");
  });

  it("does not return another user's row", async () => {
    const { client } = fakeClient([{ user_id: "someone-else", facts: fixtureFacts, fetched_at: "2026-11-27T12:00:00Z" }]);
    expect(await getProfileFacts(client, "me")).toEqual(emptyProfileFacts());
    expect(await getProfileFacts(client, "someone-else")).toEqual(fixtureFacts);
  });

  it("is empty when there is no import", async () => {
    expect(await getProfileFacts(fakeClient([]).client, "me")).toEqual(emptyProfileFacts());
  });

  it("is empty when the table is missing, for either missing-table code", async () => {
    for (const code of ["PGRST205", "42P01"]) {
      expect(await getProfileFacts(fakeClient([mine()], { error: { code } }).client, "me")).toEqual(emptyProfileFacts());
    }
  });

  it("is empty on any other database error and never throws", async () => {
    expect(await getProfileFacts(fakeClient([mine()], { error: { code: "XX000" } }).client, "me")).toEqual(emptyProfileFacts());
    expect(await getProfileFacts(fakeClient([mine()], { throws: true }).client, "me")).toEqual(emptyProfileFacts());
    expect(await getProfileFacts({ from: () => { throw new Error("no client"); } } as unknown as SupabaseClient, "me")).toEqual(emptyProfileFacts());
  });

  it("logs a failed read with its error code only (never data), and logs nothing for a missing table", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await getProfileFacts(fakeClient([mine()], { error: { code: "XX000" } }).client, "me");
      await getProfileFacts(fakeClient([mine()], { throws: true }).client, "me");
      expect(spy.mock.calls).toEqual([["linkedin_imports read failed:", "XX000"], ["linkedin_imports read failed:", "Error"]]);
      spy.mockClear();
      await getProfileFacts(fakeClient([mine()], { error: { code: "PGRST205" } }).client, "me");
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it("is empty when the stored data does not validate", async () => {
    const garbage: unknown[] = [null, "facts", 42, [], {}, { headline: 5 }, { ...emptyProfileFacts(), skills: "React" }, { ...emptyProfileFacts(), experience: [{ title: 1 }] }, { ...emptyProfileFacts(), headline: "x".repeat(5000) }];
    for (const facts of garbage) {
      expect(await getProfileFacts(fakeClient([mine({ facts })]).client, "me")).toEqual(emptyProfileFacts());
    }
  });

  it("drops fields it does not know", async () => {
    const { client } = fakeClient([mine({ facts: { ...fixtureFacts, email: "ivan.test@example.com", extra: { x: 1 } } })]);
    const facts = await getProfileFacts(client, "me");
    expect(facts).toEqual(fixtureFacts);
    expect(facts).not.toHaveProperty("email");
  });
});

describe("readLastImport", () => {
  it("returns the timestamp of the newest own import and how much it holds, without ever selecting raw", async () => {
    const { client, calls } = fakeClient([mine({ fetched_at: "2026-11-01T00:00:00Z", facts: emptyProfileFacts() }), mine({ fetched_at: "2026-11-27T12:00:00Z" })]);
    expect(await readLastImport(client, "me")).toEqual({ state: "ok", fetchedAt: "2026-11-27T12:00:00Z", entries: 13 });
    expect(calls.select).toBe("facts, fetched_at");
    expect(calls.select).not.toMatch(/raw/);
  });

  it("counts stored facts that do not validate as 0 entries (nothing readable to protect)", async () => {
    expect(await readLastImport(fakeClient([mine({ facts: { nope: true } })]).client, "me")).toEqual({ state: "ok", fetchedAt: "2026-11-27T12:00:00Z", entries: 0 });
  });

  it("separates 'never imported', 'table missing' and 'could not read'", async () => {
    expect(await readLastImport(fakeClient([]).client, "me")).toEqual({ state: "ok", fetchedAt: null, entries: 0 });
    expect(await readLastImport(fakeClient([], { error: { code: "PGRST205" } }).client, "me")).toEqual({ state: "not-ready" });
    expect(await readLastImport(fakeClient([], { error: { code: "XX000" } }).client, "me")).toEqual({ state: "error" });
    expect(await readLastImport(fakeClient([], { throws: true }).client, "me")).toEqual({ state: "error" });
  });

  it("does not see another user's import", async () => {
    const { client } = fakeClient([{ user_id: "other", facts: fixtureFacts, fetched_at: "2026-11-28T11:00:00Z" }]);
    expect(await readLastImport(client, "me")).toEqual({ state: "ok", fetchedAt: null, entries: 0 });
  });
});

describe("loadImportSummary", () => {
  it("summarises the import and says when a new one is allowed", async () => {
    const { client } = fakeClient([mine({ fetched_at: "2026-11-28T00:00:00Z" })]); // 12 h ago
    expect(await loadImportSummary(client, "me", NOW)).toEqual({
      state: "ok",
      fetchedAt: "2026-11-28T00:00:00Z",
      counts: { experience: 3, education: 2, skills: 5, languages: 2, certifications: 2, projects: 1 },
      reimportInHours: 12,
    });
    const old = await loadImportSummary(fakeClient([mine({ fetched_at: "2026-11-01T00:00:00Z" })]).client, "me", NOW);
    expect(old).toMatchObject({ state: "ok", reimportInHours: 0 });
  });

  it("is 'none' when there is no usable import and 'not-ready' when the table is missing", async () => {
    expect(await loadImportSummary(fakeClient([]).client, "me", NOW)).toEqual({ state: "none" });
    expect(await loadImportSummary(fakeClient([mine({ facts: { nope: true } })]).client, "me", NOW)).toEqual({ state: "none" });
    expect(await loadImportSummary(fakeClient([mine({ facts: emptyProfileFacts() })]).client, "me", NOW)).toEqual({ state: "none" });
    expect(await loadImportSummary(fakeClient([], { error: { code: "PGRST205" } }).client, "me", NOW)).toEqual({ state: "not-ready" });
    expect(await loadImportSummary(fakeClient([], { throws: true }).client, "me", NOW)).toEqual({ state: "none" });
  });

  it("does not summarise someone else's import", async () => {
    const { client } = fakeClient([{ user_id: "other", facts: fixtureFacts, fetched_at: "2026-11-28T00:00:00Z" }]);
    expect(await loadImportSummary(client, "me", NOW)).toEqual({ state: "none" });
  });
});

describe("the placeholder is gone", () => {
  it("reads through the client it is given", async () => {
    const limit = vi.fn(async () => ({ data: [], error: null }));
    const chain = { select: () => chain, eq: () => chain, order: () => chain, limit };
    await getProfileFacts({ from: () => chain } as unknown as SupabaseClient, "me");
    expect(limit).toHaveBeenCalledWith(1);
  });
});
