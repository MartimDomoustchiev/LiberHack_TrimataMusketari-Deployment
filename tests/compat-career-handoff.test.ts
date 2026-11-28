import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, type FakeTable, type QueryLog } from "./compat-fake-supabase";
import type { JobProfile } from "@/lib/contracts";

vi.mock("server-only", () => ({}));

const USER = "11111111-1111-4111-8111-111111111111";
const JOB = "22222222-2222-4222-8222-222222222222";
const JOB2 = "33333333-3333-4333-8333-333333333333";
const JOB3 = "44444444-4444-4444-8444-444444444444";
const OTHER = "99999999-9999-4999-8999-999999999999";

const m = vi.hoisted(() => ({
  admin: null as unknown,
  getUser: vi.fn(),
  createClient: vi.fn(),
  loadJobProfile: vi.fn(),
  loadJobProfiles: vi.fn(),
  educate: vi.fn(),
}));
vi.mock("@/app/actions/learn", () => ({ educateMeForJob: m.educate }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => m.admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: m.createClient }));
vi.mock("@/lib/compat/job-profiles", () => ({ loadJobProfile: m.loadJobProfile, loadJobProfiles: m.loadJobProfiles }));

import { startPathForJob } from "@/lib/career/handoff";
import { loadOwnRoles, markRoleInterest } from "@/lib/career/interests";

const profile = (id: string, source: JobProfile["source"] = "role"): JobProfile => ({ id, source, title: `Job ${id.slice(0, 2)}`, company: null, city: null, url: null, level: "junior", requirements: [] });

function useInterests(table: FakeTable | ((log: QueryLog) => FakeTable)) {
  const f = fakeSupabase({ job_interests: table });
  m.admin = f.client;
  return f.log;
}

beforeEach(() => {
  m.getUser.mockReset().mockResolvedValue({ data: { user: { id: USER } } });
  m.createClient.mockReset().mockImplementation(async () => ({ auth: { getUser: m.getUser } }));
  m.loadJobProfile.mockReset().mockResolvedValue(profile(JOB));
  m.loadJobProfiles.mockReset().mockResolvedValue([]);
  m.educate.mockReset().mockResolvedValue({ ok: true, addedSteps: 3 });
  useInterests({ data: null });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("startPathForJob", () => {
  it("uses the session user even if a caller supplies another user id", async () => {
    const log = useInterests({ data: [] });
    const withExtra = startPathForJob as unknown as (id: string, userId?: string) => ReturnType<typeof startPathForJob>;
    expect(await withExtra(JOB, OTHER)).toEqual({ ok: true, started: true });
    const row = log.find((q) => q.op === "insert")?.payload as Record<string, unknown>;
    expect(row.user_id).toBe(USER);
    expect(JSON.stringify(log)).not.toContain(OTHER);
  });

  it("records the choice and forwards the saved role id to ALE-6", async () => {
    const log = useInterests((q) => (q.op === "select" ? { data: [] } : { data: null }));
    expect(await startPathForJob(JOB)).toEqual({ ok: true, started: true });
    expect(m.educate).toHaveBeenCalledExactlyOnceWith(JOB, undefined);
    const insert = log.find((q) => q.op === "insert");
    const row = insert?.payload as Record<string, unknown>;
    expect(row.user_id).toBe(USER);
    expect(row.job_profile_id).toBe(JOB);
    expect(typeof row.educate_requested_at).toBe("string");
    expect(typeof row.liked_at).toBe("string"); // a chosen career is also a goal, so it shows up in loadOwnRoles
  });

  it("asks about replacement and records the choice only after the confirmed path is saved", async () => {
    const log = useInterests({ data: [] });
    m.educate.mockResolvedValueOnce({ ok: false, error: "Confirm replacement", confirmReplace: true });
    expect(await startPathForJob(JOB)).toEqual({ ok: false, reason: "confirm-replace", message: "Confirm replacement" });
    expect(m.educate).toHaveBeenCalledExactlyOnceWith(JOB, undefined);
    expect(log).toEqual([]);

    m.educate.mockImplementationOnce(async () => {
      expect(log).toEqual([]);
      return { ok: true, addedSteps: 3 };
    });
    expect(await startPathForJob(JOB, { replace: true })).toEqual({ ok: true, started: true });
    expect(m.educate).toHaveBeenNthCalledWith(2, JOB, { replace: true });
    const writes = log.filter((q) => q.op === "insert" || q.op === "update");
    expect(writes).toHaveLength(1);
    expect(writes[0].payload).toMatchObject({ user_id: USER, job_profile_id: JOB, educate_requested_at: expect.any(String) });
  });

  it.each(["The AI is busy", "AI quota used up"])("keeps the learning error %s and leaves the existing choice alone", async (error) => {
    const log = useInterests({ data: [{ liked_at: "2026-11-28T12:00:00.000Z" }] });
    m.educate.mockResolvedValue({ ok: false, error });
    expect(await startPathForJob(JOB)).toEqual({ ok: false, reason: "not-ready", message: error });
    expect(log).toEqual([]);
  });

  it("refuses a malformed id before any call", async () => {
    expect(await startPathForJob("nope")).toEqual({ ok: false, reason: "invalid" });
    expect(m.createClient).not.toHaveBeenCalled();
    expect(m.loadJobProfile).not.toHaveBeenCalled();
    expect(m.educate).not.toHaveBeenCalled();
  });

  it("refuses a signed-out visitor", async () => {
    m.getUser.mockResolvedValue({ data: { user: null } });
    expect(await startPathForJob(JOB)).toEqual({ ok: false, reason: "signed-out" });
    expect(m.loadJobProfile).not.toHaveBeenCalled();
    expect(m.educate).not.toHaveBeenCalled();
  });

  it("refuses a job profile that does not exist", async () => {
    m.loadJobProfile.mockResolvedValue(null);
    expect(await startPathForJob(JOB)).toEqual({ ok: false, reason: "not-found" });
  });

  it.each([{ code: "PGRST205" }, { code: "23505" }])("still succeeds when the path was created but the choice could not be saved (%j)", async (error) => {
    // A failed marker write must not become an error: the user would press the button again and get a second gap chapter.
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    useInterests({ error });
    expect(await startPathForJob(JOB)).toEqual({ ok: true, started: true });
    expect(m.educate).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("the path was created but the chosen career could not be saved"));
    log.mockRestore();
  });
});

describe("markRoleInterest", () => {
  it("adds a new role as liked, not chosen", async () => {
    const log = useInterests({ data: [] });
    expect(await markRoleInterest(USER, JOB, "added")).toBe("ok");
    const row = log.find((q) => q.op === "insert")?.payload as Record<string, unknown>;
    expect(row).toMatchObject({ user_id: USER, job_profile_id: JOB, educate_requested_at: null });
    expect(typeof row.liked_at).toBe("string");
  });

  it("choosing an existing row updates it for this user and job only", async () => {
    const log = useInterests((q) => (q.op === "select" ? { data: [{ liked_at: "2026-01-01T00:00:00Z" }] } : { data: null }));
    expect(await markRoleInterest(USER, JOB, "chosen")).toBe("ok");
    const update = log.find((q) => q.op === "update");
    expect(Object.keys(update?.payload as object)).toEqual(["educate_requested_at"]);
    expect(update?.filters).toEqual(expect.arrayContaining([["user_id", USER], ["job_profile_id", JOB]]));
  });

  it("adding a role that is already there changes nothing", async () => {
    const log = useInterests((q) => (q.op === "select" ? { data: [{ liked_at: "2026-01-01T00:00:00Z" }] } : { data: null }));
    expect(await markRoleInterest(USER, JOB, "added")).toBe("ok");
    expect(log.some((q) => q.op === "update" || q.op === "insert")).toBe(false);
  });

  it("a row that only has educate_requested_at (the jobs area's 'Educate me') becomes a goal when the person adds or chooses it", async () => {
    const log = useInterests((q) => (q.op === "select" ? { data: [{ liked_at: null }] } : { data: null }));
    expect(await markRoleInterest(USER, JOB, "added")).toBe("ok");
    const update = log.find((q) => q.op === "update");
    expect(Object.keys(update?.payload as object)).toEqual(["liked_at"]);
  });

  it("reads with limit(1) and takes the first row: two rows for one role (a race) do not break it", async () => {
    // maybeSingle() would fail on two rows; the first row of a list is used instead
    const log = useInterests((q) => (q.op === "select" ? { data: [{ liked_at: "2026-01-01T00:00:00Z" }, { liked_at: null }] } : { data: null }));
    expect(await markRoleInterest(USER, JOB, "chosen")).toBe("ok");
    expect(log.some((q) => q.op === "update")).toBe(true);
    expect(log.find((q) => q.op === "select")?.limit).toBe(1);
  });

  it("recovers when the same row was inserted a moment ago", async () => {
    const log = useInterests((q) => (q.op === "insert" ? { error: { code: "23505" } } : { data: [] }));
    expect(await markRoleInterest(USER, JOB, "chosen")).toBe("ok");
    const update = log.find((q) => q.op === "update");
    expect(update).toBeDefined();
    // the row that won the race may be the jobs area's educate-only row: it must end up liked, or it is not a career
    expect(Object.keys(update?.payload as object)).toEqual(expect.arrayContaining(["educate_requested_at", "liked_at"]));
  });

  it("refuses malformed ids without a query, and never throws", async () => {
    const log = useInterests({ data: null });
    expect(await markRoleInterest("nope", JOB, "added")).toBe("failed");
    expect(await markRoleInterest(USER, "nope", "added")).toBe("failed");
    expect(log).toHaveLength(0);
    useInterests({ throws: true });
    expect(await markRoleInterest(USER, JOB, "added")).toBe("failed");
  });
});

describe("loadOwnRoles", () => {
  const user = (table: FakeTable) => fakeSupabase({ job_interests: table });
  const STAMP = (day: number) => `2026-01-${String(day).padStart(2, "0")}T00:00:00Z`;

  it("reads only this user's liked rows (in the query too) and returns only role profiles", async () => {
    const f = user({
      data: [
        { job_profile_id: JOB, liked_at: STAMP(1), educate_requested_at: null },
        { job_profile_id: JOB2, liked_at: STAMP(2), educate_requested_at: STAMP(5) },
        { job_profile_id: JOB3, liked_at: STAMP(3), educate_requested_at: STAMP(9) },
        { job_profile_id: "not-a-uuid", liked_at: STAMP(4), educate_requested_at: "2027-01-01T00:00:00Z" },
      ],
    });
    // JOB3 is a job ad, not a career: it is not a role, so it can never be "the chosen career"
    m.loadJobProfiles.mockResolvedValue([profile(JOB), profile(JOB2), profile(JOB3, "external")]);
    const own = await loadOwnRoles(f.client, USER);
    expect(f.log[0].filters).toEqual(expect.arrayContaining([["user_id", USER], ["liked_at:not.is", null]]));
    expect(m.loadJobProfiles).toHaveBeenCalledWith([JOB, JOB2, JOB3]);
    expect(own.roles.map((r) => r.id)).toEqual([JOB2, JOB]); // newest goal first
    expect(own.chosen?.id).toBe(JOB2);
  });

  it("has no chosen career when nothing was chosen", async () => {
    const f = user({ data: [{ job_profile_id: JOB, liked_at: STAMP(1), educate_requested_at: null }] });
    m.loadJobProfiles.mockResolvedValue([profile(JOB)]);
    expect((await loadOwnRoles(f.client, USER)).chosen).toBeNull();
  });

  describe("THE AGREED RULE: only a row with liked_at is a career goal (the jobs area writes educate-only rows)", () => {
    it("a row with only educate_requested_at is not a goal and never the chosen career, even when it is the newest", async () => {
      const f = user({
        data: [
          // the jobs area's "Educate me for this job" on a pasted job saved as a "role": educate only
          { job_profile_id: JOB3, liked_at: null, educate_requested_at: STAMP(20) },
          { job_profile_id: JOB, liked_at: STAMP(1), educate_requested_at: STAMP(2) },
        ],
      });
      m.loadJobProfiles.mockResolvedValue([profile(JOB), profile(JOB3)]);
      const own = await loadOwnRoles(f.client, USER);
      expect(own.roles.map((r) => r.id)).toEqual([JOB]);
      expect(own.chosen?.id).toBe(JOB);
    });

    it("with only educate-only rows there are no goals and nothing is chosen", async () => {
      const f = user({ data: [{ job_profile_id: JOB3, liked_at: null, educate_requested_at: STAMP(20) }, { job_profile_id: JOB2, liked_at: "", educate_requested_at: STAMP(21) }] });
      m.loadJobProfiles.mockResolvedValue([profile(JOB2), profile(JOB3)]);
      expect(await loadOwnRoles(f.client, USER)).toEqual({ roles: [], chosen: null });
    });

    it("an educate-only role does not count towards the goals, so it cannot use up the cap of 12", async () => {
      const educateOnly = Array.from({ length: 30 }, (_, i) => ({ job_profile_id: `55555555-5555-4555-8555-5555555555${String(10 + i)}`, liked_at: null, educate_requested_at: STAMP(1 + (i % 28)) }));
      const f = user({ data: [...educateOnly, { job_profile_id: JOB, liked_at: STAMP(1), educate_requested_at: null }] });
      m.loadJobProfiles.mockResolvedValue([...educateOnly.map((r) => profile(r.job_profile_id)), profile(JOB)]);
      const own = await loadOwnRoles(f.client, USER);
      expect(own.roles.map((r) => r.id)).toEqual([JOB]);
    });

    it("a liked role that was also chosen is the chosen career; the latest choice wins", async () => {
      const f = user({
        data: [
          { job_profile_id: JOB, liked_at: STAMP(1), educate_requested_at: STAMP(7) },
          { job_profile_id: JOB2, liked_at: STAMP(2), educate_requested_at: STAMP(9) },
          { job_profile_id: JOB3, liked_at: STAMP(3), educate_requested_at: null },
        ],
      });
      m.loadJobProfiles.mockResolvedValue([profile(JOB), profile(JOB2), profile(JOB3)]);
      const own = await loadOwnRoles(f.client, USER);
      expect(own.roles.map((r) => r.id)).toEqual([JOB3, JOB2, JOB]);
      expect(own.chosen?.id).toBe(JOB2);
    });

    it("two rows for one role are merged: one goal, the latest choice counts", async () => {
      const f = user({
        data: [
          { job_profile_id: JOB, liked_at: STAMP(1), educate_requested_at: null },
          { job_profile_id: JOB, liked_at: STAMP(2), educate_requested_at: STAMP(8) },
          { job_profile_id: JOB, liked_at: null, educate_requested_at: STAMP(30) }, // an educate-only duplicate is ignored
        ],
      });
      m.loadJobProfiles.mockResolvedValue([profile(JOB)]);
      const own = await loadOwnRoles(f.client, USER);
      expect(own.roles.map((r) => r.id)).toEqual([JOB]);
      expect(own.chosen?.id).toBe(JOB);
    });

    it("the query asks for liked rows only, newest first, so educate-only rows (NULL sorts first on a descending order) cannot crowd out the goals", async () => {
      const f = user({ data: [] });
      await loadOwnRoles(f.client, USER);
      expect(f.log[0].filters).toEqual(expect.arrayContaining([["liked_at:not.is", null]]));
      expect(f.log[0].order).toEqual([["liked_at", false]]);
      expect(f.log[0].limit).toBe(50);
    });
  });

  it("only asks for the profiles of this user's own rows", async () => {
    const f = user({ data: [{ job_profile_id: JOB, liked_at: STAMP(1), educate_requested_at: null }] });
    m.loadJobProfiles.mockResolvedValue([profile(JOB), profile(JOB2)]); // a profile that is not in any of the user's rows
    const own = await loadOwnRoles(f.client, USER);
    expect(m.loadJobProfiles).toHaveBeenCalledWith([JOB]);
    expect(own.roles.map((r) => r.id)).toEqual([JOB]);
  });

  it("is empty for a missing table or a thrown error", async () => {
    expect(await loadOwnRoles(user({ error: { code: "PGRST205" } }).client, USER)).toEqual({ roles: [], chosen: null });
    expect(await loadOwnRoles(user({ throws: true }).client, USER)).toEqual({ roles: [], chosen: null });
  });
});
