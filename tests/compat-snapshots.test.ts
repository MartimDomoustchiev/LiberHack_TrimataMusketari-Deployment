import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, type FakeTable, type QueryLog } from "./compat-fake-supabase";

vi.mock("server-only", () => ({}));

const admin = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin.client }));

import { readCompatDeltas, trackCompat } from "@/lib/compat/snapshots";
import { cleanPercent, dayKey, deltaSince, planSnapshots, snapshotRowsFrom } from "@/lib/compat/snapshots-core";

const USER = "11111111-1111-4111-8111-111111111111";
const JOB_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const JOB_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("snapshots-core", () => {
  it("dayKey is the date in Sofia, so 'once a day' changes at midnight in Bulgaria and not at 02:00 or 03:00", () => {
    expect(dayKey(new Date("2026-11-28T10:00:00Z"))).toBe("2026-11-28");
    // winter (UTC+2): 22:30 UTC is already 00:30 on the next day in Sofia
    expect(dayKey(new Date("2026-11-28T22:30:00Z"))).toBe("2026-11-29");
    expect(dayKey(new Date("2026-11-28T21:59:59Z"))).toBe("2026-11-28");
    // summer (UTC+3): 21:30 UTC is 00:30 on the next day
    expect(dayKey(new Date("2026-07-15T21:30:00Z"))).toBe("2026-07-16");
    expect(dayKey(new Date("2026-07-15T20:59:59Z"))).toBe("2026-07-15");
  });

  it("deltaSince reports only a rise", () => {
    expect(deltaSince(40, 52)).toBe(12);
    expect(deltaSince(40, 40)).toBeNull();
    expect(deltaSince(60, 50)).toBeNull();
    expect(deltaSince(null, 50)).toBeNull();
  });

  it("cleanPercent clamps and rounds", () => {
    expect(cleanPercent(104.6)).toBe(100);
    expect(cleanPercent(-3)).toBe(0);
    expect(cleanPercent("42")).toBe(42);
    expect(cleanPercent("x")).toBeNull();
  });

  it("writes at most one snapshot per job per day, and none when today's is there", () => {
    const existing = [{ job_profile_id: JOB_A, percent: 30, snapshot_day: "2026-11-28" }];
    const plan = planSnapshots(existing, [{ jobProfileId: JOB_A, percent: 45 }, { jobProfileId: JOB_B, percent: 10 }, { jobProfileId: JOB_B, percent: 11 }], "2026-11-28");
    expect(plan.toInsert).toEqual([{ job_profile_id: JOB_B, percent: 10, snapshot_day: "2026-11-28" }]);
  });

  it("the delta is the current % minus the FIRST snapshot", () => {
    const existing = [
      { job_profile_id: JOB_A, percent: 50, snapshot_day: "2026-11-27" },
      { job_profile_id: JOB_A, percent: 20, snapshot_day: "2026-11-25" },
      { job_profile_id: JOB_A, percent: 35, snapshot_day: "2026-11-26" },
    ];
    const plan = planSnapshots(existing, [{ jobProfileId: JOB_A, percent: 62 }], "2026-11-28");
    expect(plan.deltas.get(JOB_A)).toBe(42);
    expect(plan.toInsert).toHaveLength(1);
  });

  it("a job seen for the first time has no delta", () => {
    const plan = planSnapshots([], [{ jobProfileId: JOB_A, percent: 40 }], "2026-11-28");
    expect(plan.deltas.get(JOB_A)).toBeNull();
    expect(plan.toInsert).toEqual([{ job_profile_id: JOB_A, percent: 40, snapshot_day: "2026-11-28" }]);
  });

  it("snapshotRowsFrom drops malformed rows", () => {
    expect(snapshotRowsFrom([{ job_profile_id: JOB_A, percent: "55", snapshot_day: "2026-11-28T00:00:00Z" }, { percent: 1 }, null, { job_profile_id: JOB_A, percent: "x", snapshot_day: "d" }])).toEqual([
      { job_profile_id: JOB_A, percent: 55, snapshot_day: "2026-11-28" },
    ]);
    expect(snapshotRowsFrom("junk")).toEqual([]);
  });
});

describe("trackCompat", () => {
  let writes: QueryLog[];
  const useDb = (read: FakeTable, write: FakeTable | ((log: QueryLog) => FakeTable) = { data: null }) => {
    const user = fakeSupabase({ compat_snapshots: read });
    const adminDb = fakeSupabase({ compat_snapshots: write });
    admin.client = adminDb.client;
    writes = adminDb.log;
    return { client: user.client, readLog: user.log };
  };

  beforeEach(() => {
    writes = [];
  });

  it("reads only the user's own rows and writes a snapshot owned by that user", async () => {
    const { client, readLog } = useDb({ data: [] });
    const deltas = await trackCompat(client, USER, [{ jobProfileId: JOB_A, percent: 40 }]);
    expect(deltas.get(JOB_A)).toBeNull();
    expect(readLog[0].columns).toBe("job_profile_id, percent, snapshot_day");
    expect(readLog[0].order).toEqual([["snapshot_day", true]]);
    expect(readLog[0].filters).toEqual(expect.arrayContaining([["user_id", USER]]));
    const insert = writes.find((q) => q.op === "insert");
    expect(insert?.payload).toEqual([{ job_profile_id: JOB_A, percent: 40, snapshot_day: dayKey(), user_id: USER }]);
  });

  it("does not write a second snapshot on the same day", async () => {
    const { client } = useDb({ data: [{ job_profile_id: JOB_A, percent: 40, snapshot_day: dayKey() }] });
    await trackCompat(client, USER, [{ jobProfileId: JOB_A, percent: 55 }]);
    expect(writes.some((q) => q.op === "insert")).toBe(false);
  });

  it("returns the rise since the first snapshot", async () => {
    const { client } = useDb({ data: [{ job_profile_id: JOB_A, percent: 40, snapshot_day: "2026-01-01" }] });
    const deltas = await trackCompat(client, USER, [{ jobProfileId: JOB_A, percent: 55 }]);
    expect(deltas.get(JOB_A)).toBe(15);
  });

  it("is tolerant of a missing table: no line, no write, no error", async () => {
    const { client } = useDb({ error: { code: "PGRST205" } });
    const deltas = await trackCompat(client, USER, [{ jobProfileId: JOB_A, percent: 40 }]);
    expect(deltas.size).toBe(0);
    expect(writes).toHaveLength(0);
  });

  it("is tolerant of a thrown read and of a failing write", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const thrown = useDb({ throws: true });
    expect((await trackCompat(thrown.client, USER, [{ jobProfileId: JOB_A, percent: 40 }])).size).toBe(0);
    const failing = useDb({ data: [] }, { error: { code: "XX000" } });
    await expect(trackCompat(failing.client, USER, [{ jobProfileId: JOB_A, percent: 40 }])).resolves.toBeInstanceOf(Map);
    spy.mockRestore();
  });

  it("retries one by one when a unique index refuses the batch", async () => {
    const { client } = useDb({ data: [] }, { error: { code: "23505" } });
    await trackCompat(client, USER, [{ jobProfileId: JOB_A, percent: 40 }, { jobProfileId: JOB_B, percent: 50 }]);
    expect(writes.filter((q) => q.op === "insert")).toHaveLength(3); // the batch, then each row
  });

  it("one bad row (for example a job profile that was deleted: a foreign-key error) does not drop the others", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // the batch fails with a foreign-key error; of the single rows only the one for JOB_A is refused
    const { client } = useDb({ data: [] }, (q) => {
      const payload = q.payload as unknown;
      if (Array.isArray(payload)) return { error: { code: "23503" } };
      return (payload as { job_profile_id: string }).job_profile_id === JOB_A ? { error: { code: "23503" } } : { data: null };
    });
    await trackCompat(client, USER, [{ jobProfileId: JOB_A, percent: 40 }, { jobProfileId: JOB_B, percent: 50 }]);
    const singles = writes.filter((q) => q.op === "insert" && !Array.isArray(q.payload));
    expect(singles.map((q) => (q.payload as { job_profile_id: string }).job_profile_id)).toEqual([JOB_A, JOB_B]); // both were tried
    expect(singles.every((q) => (q.payload as { user_id: string }).user_id === USER)).toBe(true);
    expect(spy).toHaveBeenCalled(); // the failure is logged (code only)
    expect(JSON.stringify(spy.mock.calls)).not.toContain(USER);
    spy.mockRestore();
  });

  it("a batch that fails because the table is missing is not retried", async () => {
    const { client } = useDb({ data: [] }, { error: { code: "PGRST205" } });
    await trackCompat(client, USER, [{ jobProfileId: JOB_A, percent: 40 }, { jobProfileId: JOB_B, percent: 50 }]);
    expect(writes.filter((q) => q.op === "insert")).toHaveLength(1);
  });

  it("ignores malformed job ids", async () => {
    const { client, readLog } = useDb({ data: [] });
    expect((await trackCompat(client, USER, [{ jobProfileId: "nope", percent: 40 }])).size).toBe(0);
    expect(readLog).toHaveLength(0);
  });

  it("readCompatDeltas writes nothing", async () => {
    const { client } = useDb({ data: [{ job_profile_id: JOB_A, percent: 10, snapshot_day: "2026-01-01" }] });
    const deltas = await readCompatDeltas(client, USER, [{ jobProfileId: JOB_A, percent: 30 }]);
    expect(deltas.get(JOB_A)).toBe(20);
    expect(writes).toHaveLength(0);
  });
});
