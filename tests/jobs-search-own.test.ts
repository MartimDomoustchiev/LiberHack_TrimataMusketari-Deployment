import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Our own listings as the sixth source, and the "Educate me" click record: both against a recording fake of the Supabase
 * client (no database, no network).
 */

type Call = { table: string; ops: [string, unknown[]][] };
const h = vi.hoisted(() => ({ calls: [] as { table: string; ops: [string, unknown[]][] }[], respond: null as unknown as (call: { table: string; ops: [string, unknown[]][] }) => Record<string, unknown> }));

function fakeClient() {
  return {
    from: (table: string) => {
      const call: Call = { table, ops: [] };
      h.calls.push(call);
      const builder: Record<string, unknown> = new Proxy(
        {},
        {
          get: (_t, prop: string) => {
            if (prop === "then") return (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null, ...h.respond(call) });
            return (...args: unknown[]) => {
              call.ops.push([prop, args]);
              return builder;
            };
          },
        },
      );
      return builder;
    },
  };
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => fakeClient() }));

const { searchOwnListings } = await import("@/lib/jobs/own-listings");
const { recordEducateInterest } = await import("@/lib/jobs/interests");

const has = (call: Call, method: string, ...args: unknown[]) => call.ops.some(([m, a]) => m === method && JSON.stringify(a) === JSON.stringify(args));

beforeEach(() => {
  h.calls.length = 0;
  h.respond = () => ({});
});

const listing = (id: string, kind: "internship" | "job", created: string) => ({
  id,
  employer_id: "e1",
  company: "Pixel",
  title: `Listing ${id}`,
  category: "engineering",
  kind,
  city: "Sofia",
  workplace: "hybrid",
  schedule: "full_time",
  is_summer: false,
  paid: true,
  pay_text: "500 лв.",
  skills: ["React"],
  created_at: created,
});

describe("searchOwnListings", () => {
  it("reads the listings table through the given (signed-in user's) client, once for internships and once for jobs, newest first", async () => {
    h.respond = (call) => ({ data: [listing(call.ops.some(([m, a]) => m === "eq" && a[0] === "kind" && a[1] === "job") ? "job1" : "int1", "internship", "2026-11-27T10:00:00Z")] });
    const out = await searchOwnListings(fakeClient() as never, "react developer");
    expect(h.calls).toHaveLength(2);
    expect(h.calls.every((c) => c.table === "listings")).toBe(true);
    expect(h.calls.map((c) => c.ops.find(([m, a]) => m === "eq" && a[0] === "kind")?.[1][1]).sort()).toEqual(["internship", "job"]);
    expect(h.calls.every((c) => has(c, "eq", "status", "open"))).toBe(true); // the board's own filter: only open listings
    expect(out.map((l) => l.id).sort()).toEqual(["int1", "job1"]);
    expect(out[0]).toEqual(expect.objectContaining({ title: expect.any(String), company: "Pixel", skills: ["React"] }));
    expect(Object.keys(out[0])).not.toContain("employer_id");
  });

  it("limits the list and sorts the two kinds together, newest first", async () => {
    h.respond = (call) => ({
      data: call.ops.some(([m, a]) => m === "eq" && a[1] === "job")
        ? [listing("j1", "job", "2026-11-28T10:00:00Z")]
        : [listing("i1", "internship", "2026-11-26T10:00:00Z"), listing("i2", "internship", "2026-11-29T10:00:00Z")],
    });
    const out = await searchOwnListings(fakeClient() as never, "react", 2);
    expect(out.map((l) => l.id)).toEqual(["i2", "j1"]);
  });

  it("shows nothing for a keyword with no usable word, instead of every listing", async () => {
    expect(await searchOwnListings(fakeClient() as never, "c#")).toEqual([]);
    expect(await searchOwnListings(fakeClient() as never, "go")).toEqual([]);
    expect(h.calls).toHaveLength(0);
  });

  it("a two-letter word that names a category still searches that category", async () => {
    h.respond = () => ({ data: [] });
    await searchOwnListings(fakeClient() as never, "it");
    expect(h.calls).toHaveLength(2);
  });

  it("returns what it has when one query fails, and nothing when the table is missing", async () => {
    h.respond = (call) => (call.ops.some(([m, a]) => m === "eq" && a[1] === "job") ? { error: { code: "XX000", message: "boom" } } : { data: [listing("i1", "internship", "2026-11-26T10:00:00Z")] });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect((await searchOwnListings(fakeClient() as never, "react")).map((l) => l.id)).toEqual(["i1"]);
    spy.mockRestore();
    h.respond = () => ({ error: { code: "PGRST205", message: "no table" } });
    expect(await searchOwnListings(fakeClient() as never, "react")).toEqual([]);
  });
});

describe("recordEducateInterest", () => {
  it("inserts a row for the user and the job profile when there is none", async () => {
    h.respond = (call) => (has(call, "select", "user_id") ? { data: [] } : {});
    await recordEducateInterest("u1", "p1");
    expect(h.calls).toHaveLength(2);
    const insert = h.calls[1].ops.find(([m]) => m === "insert")!;
    expect(insert[1][0]).toMatchObject({ user_id: "u1", job_profile_id: "p1" });
    expect((insert[1][0] as { educate_requested_at: string }).educate_requested_at).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it("updates the existing row of that user and profile instead of adding another", async () => {
    h.respond = (call) => (has(call, "select", "user_id") ? { data: [{ user_id: "u1" }] } : {});
    await recordEducateInterest("u1", "p1");
    const write = h.calls[1];
    expect(write.ops.some(([m]) => m === "update")).toBe(true);
    expect(has(write, "eq", "user_id", "u1")).toBe(true);
    expect(has(write, "eq", "job_profile_id", "p1")).toBe(true);
  });

  it("never writes liked_at, whether it adds a row or updates one: only the careers area likes a career (a pasted job is a 'role' profile)", async () => {
    h.respond = (call) => (has(call, "select", "user_id") ? { data: [] } : {});
    await recordEducateInterest("u1", "p1");
    const inserted = h.calls[1].ops.find(([m]) => m === "insert")![1][0] as Record<string, unknown>;
    expect(Object.keys(inserted).sort()).toEqual(["educate_requested_at", "job_profile_id", "user_id"]);

    h.calls.length = 0;
    h.respond = (call) => (has(call, "select", "user_id") ? { data: [{ user_id: "u1" }] } : {});
    await recordEducateInterest("u1", "p1");
    const patch = h.calls[1].ops.find(([m]) => m === "update")![1][0] as Record<string, unknown>;
    expect(Object.keys(patch)).toEqual(["educate_requested_at"]);
    // nothing in what was sent, in either call, mentions liked_at
    expect(JSON.stringify(h.calls)).not.toContain("liked_at");
  });

  it("never throws and never logs when the table is missing (the click is only a signal)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    h.respond = () => ({ error: { code: "PGRST205" } });
    await expect(recordEducateInterest("u1", "p1")).resolves.toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("never throws on any other failure either, and logs only the code", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    h.respond = () => ({ error: { code: "XX000", message: "contains user-secret@example.com" } });
    await expect(recordEducateInterest("u1", "p1")).resolves.toBeUndefined();
    expect(JSON.stringify(spy.mock.calls)).not.toContain("user-secret");
    spy.mockRestore();
  });
});
