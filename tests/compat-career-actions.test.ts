import { beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeSkill, type JobProfile } from "@/lib/contracts";
import { careerEn } from "@/lib/i18n/career";

vi.mock("server-only", () => ({}));

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "99999999-9999-4999-8999-999999999999";
const JOB = "22222222-2222-4222-8222-222222222222";

const m = vi.hoisted(() => ({
  disabled: false,
  role: "youth" as "youth" | "employer",
  requireUser: vi.fn(),
  revalidatePath: vi.fn(),
  takeAiQuota: vi.fn(),
  moderationError: vi.fn(),
  startPathForJob: vi.fn(),
  loadOwnRoles: vi.fn(),
  markRoleInterest: vi.fn(),
  extractRequirements: vi.fn(),
  loadJobProfile: vi.fn(),
  saveJobProfile: vi.fn(),
  findRoleProfile: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/lib/session", () => ({ requireUser: m.requireUser }));
vi.mock("@/lib/career/t", () => ({ getCareerT: async () => ({ lang: "en", t: { moderation: { blocked: "blocked" } }, c: careerEn }) }));
vi.mock("@/lib/career/guard", () => ({ v3Disabled: () => m.disabled }));
vi.mock("@/lib/ai/path", () => ({ MAX_DREAM_LENGTH: 120 }));
vi.mock("@/lib/ai/usage", () => ({ takeAiQuota: m.takeAiQuota }));
vi.mock("@/lib/moderation", () => ({ moderationError: m.moderationError }));
vi.mock("@/lib/career/handoff", () => ({ startPathForJob: m.startPathForJob }));
vi.mock("@/lib/career/interests", () => ({ loadOwnRoles: m.loadOwnRoles, markRoleInterest: m.markRoleInterest }));
vi.mock("@/lib/compat/requirements", () => ({ extractRequirements: m.extractRequirements }));
vi.mock("@/lib/compat/job-profiles", () => ({ loadJobProfile: m.loadJobProfile, saveJobProfile: m.saveJobProfile, findRoleProfile: m.findRoleProfile }));

import { addDreamCareer, chooseCareer } from "@/app/actions/career-careers";

const c = careerEn;
const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.set(key, value);
  return fd;
};
const jobProfile = (over: Partial<JobProfile> = {}): JobProfile => ({ id: JOB, source: "role", title: "Frontend developer", company: null, city: null, url: null, level: "junior", requirements: [], ...over });

beforeEach(() => {
  for (const fn of Object.values(m)) if (typeof fn === "function" && "mockReset" in fn) (fn as ReturnType<typeof vi.fn>).mockReset();
  m.disabled = false;
  m.role = "youth";
  m.requireUser.mockImplementation(async () => ({ supabase: {}, user: { id: USER }, profile: { role: m.role } }));
  m.takeAiQuota.mockResolvedValue({ ok: true });
  m.moderationError.mockResolvedValue(null);
  m.startPathForJob.mockResolvedValue({ ok: true, started: true });
  m.loadOwnRoles.mockResolvedValue({ roles: [], chosen: null });
  m.markRoleInterest.mockResolvedValue("ok");
  m.extractRequirements.mockResolvedValue([]);
  m.loadJobProfile.mockResolvedValue(jobProfile());
  m.saveJobProfile.mockImplementation(async (p: Omit<JobProfile, "id">) => ({ ...p, id: JOB }));
  m.findRoleProfile.mockResolvedValue(null);
});

describe("chooseCareer", () => {
  it("answers 'not ready' and touches nothing when FEATURE_V3 is off", async () => {
    m.disabled = true;
    expect(await chooseCareer(undefined, form({ job_profile_id: JOB }))).toEqual({ error: c.common.notReady });
    expect(m.requireUser).not.toHaveBeenCalled();
    expect(m.loadJobProfile).not.toHaveBeenCalled();
    expect(m.startPathForJob).not.toHaveBeenCalled();
  });

  it("refuses employers", async () => {
    m.role = "employer";
    expect(await chooseCareer(undefined, form({ job_profile_id: JOB }))).toEqual({ error: c.common.errGeneric });
    expect(m.startPathForJob).not.toHaveBeenCalled();
  });

  it("refuses a forged, malformed or missing id without querying", async () => {
    for (const bad of ["", "1 or 1=1", "../../etc/passwd", "not-a-uuid"]) {
      expect(await chooseCareer(undefined, form({ job_profile_id: bad }))).toEqual({ error: c.careers.errNotFound });
    }
    expect(await chooseCareer(undefined, form({}))).toEqual({ error: c.careers.errNotFound });
    expect(m.loadJobProfile).not.toHaveBeenCalled();
    expect(m.startPathForJob).not.toHaveBeenCalled();
  });

  it("refuses an id that does not exist, and a job profile that is not a role", async () => {
    m.loadJobProfile.mockResolvedValue(null);
    expect(await chooseCareer(undefined, form({ job_profile_id: JOB }))).toEqual({ error: c.careers.errNotFound });
    m.loadJobProfile.mockResolvedValue(jobProfile({ source: "external" }));
    expect(await chooseCareer(undefined, form({ job_profile_id: JOB }))).toEqual({ error: c.careers.errNotFound });
    expect(m.startPathForJob).not.toHaveBeenCalled();
  });

  it("records the choice for the job id only (a user id in the form is ignored) and refreshes the page", async () => {
    await expect(chooseCareer(undefined, form({ job_profile_id: JOB, user_id: OTHER })))
      .rejects.toThrow("redirect:/path");
    expect(m.startPathForJob).toHaveBeenCalledTimes(1);
    expect(m.startPathForJob).toHaveBeenCalledWith(JOB, undefined);
    expect(m.revalidatePath).toHaveBeenCalledWith("/career");
  });

  it.each(["true", "0", "yes", " 1"])("asks to confirm when replace is %j", async (replace) => {
    const message = "Confirm replacement";
    m.startPathForJob.mockResolvedValue({ ok: false, reason: "confirm-replace", message });
    expect(await chooseCareer(undefined, form({ job_profile_id: JOB, replace }))).toEqual({ error: message, confirmReplace: true });
    expect(m.startPathForJob).toHaveBeenCalledExactlyOnceWith(JOB, undefined);
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it("opens the path once the user confirms the replacement with replace=1", async () => {
    const message = "Confirm replacement";
    m.startPathForJob.mockResolvedValueOnce({ ok: false, reason: "confirm-replace", message });
    const state = await chooseCareer(undefined, form({ job_profile_id: JOB }));
    expect(state).toEqual({ error: message, confirmReplace: true });
    expect(m.startPathForJob).toHaveBeenNthCalledWith(1, JOB, undefined);
    expect(m.revalidatePath).not.toHaveBeenCalled();

    await expect(chooseCareer(state, form({ job_profile_id: JOB, replace: "1" }))).rejects.toThrow("redirect:/path");
    expect(m.startPathForJob).toHaveBeenNthCalledWith(2, JOB, { replace: true });
    expect(m.revalidatePath).toHaveBeenCalledExactlyOnceWith("/career");
  });

  it("shows the learning action's exact error message", async () => {
    const message = "AI quota used up";
    m.startPathForJob.mockResolvedValue({ ok: false, reason: "not-ready", message });
    expect(await chooseCareer(undefined, form({ job_profile_id: JOB }))).toEqual({ error: message });
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it("uses the existing messages for handoff failures without a learning error", async () => {
    m.startPathForJob.mockResolvedValue({ ok: false, reason: "not-ready" });
    expect(await chooseCareer(undefined, form({ job_profile_id: JOB }))).toEqual({ error: c.common.notReady });
    m.startPathForJob.mockResolvedValue({ ok: false, reason: "failed" });
    expect(await chooseCareer(undefined, form({ job_profile_id: JOB }))).toEqual({ error: c.common.errGeneric });
    m.startPathForJob.mockResolvedValue({ ok: false, reason: "not-found" });
    expect(await chooseCareer(undefined, form({ job_profile_id: JOB }))).toEqual({ error: c.careers.errNotFound });
  });
});

describe("addDreamCareer", () => {
  it("answers 'not ready' and touches nothing when FEATURE_V3 is off", async () => {
    m.disabled = true;
    expect(await addDreamCareer(undefined, form({ dream: "Game designer" }))).toEqual({ error: c.common.notReady });
    expect(m.requireUser).not.toHaveBeenCalled();
    expect(m.saveJobProfile).not.toHaveBeenCalled();
  });

  it("refuses employers and a dream that is too short", async () => {
    expect(await addDreamCareer(undefined, form({ dream: "ab" }))).toEqual({ error: c.careers.dream.errShort });
    expect(await addDreamCareer(undefined, form({}))).toEqual({ error: c.careers.dream.errShort });
    expect(m.moderationError).not.toHaveBeenCalled();
    m.role = "employer";
    expect(await addDreamCareer(undefined, form({ dream: "Game designer" }))).toEqual({ error: c.common.errGeneric });
  });

  it("runs the word filter on the typed text and saves nothing when it is blocked", async () => {
    m.moderationError.mockResolvedValue("blocked");
    expect(await addDreamCareer(undefined, form({ dream: "something rude" }))).toEqual({ error: "blocked" });
    expect(m.moderationError.mock.calls[0][1]).toEqual(["something rude"]);
    expect(m.takeAiQuota).not.toHaveBeenCalled();
    expect(m.saveJobProfile).not.toHaveBeenCalled();
    expect(m.markRoleInterest).not.toHaveBeenCalled();
  });

  it("takes AI quota (route name at most 20 characters) and saves nothing when it is used up", async () => {
    m.takeAiQuota.mockResolvedValue({ ok: false, message: "slow down" });
    expect(await addDreamCareer(undefined, form({ dream: "Game designer" }))).toEqual({ error: "slow down" });
    expect(m.takeAiQuota.mock.calls[0][2]).toBe("career_dream");
    expect("career_dream".length).toBeLessThanOrEqual(20);
    expect(m.saveJobProfile).not.toHaveBeenCalled();
  });

  it("stops at 12 own goals", async () => {
    m.loadOwnRoles.mockResolvedValue({ roles: Array.from({ length: 12 }, () => jobProfile()), chosen: null });
    expect(await addDreamCareer(undefined, form({ dream: "Game designer" }))).toEqual({ error: c.careers.dream.errTooMany });
    expect(m.saveJobProfile).not.toHaveBeenCalled();
  });

  it("turns the dream into a role profile and adds it to the SIGNED-IN user's goals only", async () => {
    const reqs = [{ skill: normalizeSkill("unity"), label: "Unity", weight: 3, minLevel: 50 }];
    m.extractRequirements.mockResolvedValue(reqs);
    const result = await addDreamCareer(undefined, form({ dream: "Senior game designer", user_id: OTHER }));
    expect(result).toEqual({ ok: true, message: c.careers.dream.added });
    expect(m.saveJobProfile).toHaveBeenCalledWith({ source: "role", title: "Senior game designer", company: null, city: null, url: null, level: "senior", requirements: reqs });
    expect(m.markRoleInterest).toHaveBeenCalledWith(USER, JOB, "added");
    expect(m.markRoleInterest.mock.calls[0][0]).not.toBe(OTHER);
    expect(m.revalidatePath).toHaveBeenCalledWith("/career");
  });

  it("caps the title at 80 characters and the typed text is passed to the model only as the title", async () => {
    await addDreamCareer(undefined, form({ dream: "d".repeat(500) }));
    const saved = m.saveJobProfile.mock.calls[0][0];
    expect(saved.title.length).toBeLessThanOrEqual(80);
    expect(m.extractRequirements.mock.calls[0][0].description).toBeNull();
  });

  it("uses a matching built-in role's requirements when the AI cannot tell, and none for gibberish", async () => {
    await addDreamCareer(undefined, form({ dream: "Frontend developer" }));
    expect(m.saveJobProfile.mock.calls[0][0].requirements.length).toBeGreaterThan(3);
    m.saveJobProfile.mockClear();
    await addDreamCareer(undefined, form({ dream: "xqzvv blorp" }));
    expect(m.saveJobProfile.mock.calls[0][0].requirements).toEqual([]);
  });

  it("reuses a role that is already saved with its requirements: no AI call and no quota, the same dream twice is one extraction", async () => {
    const req = { skill: normalizeSkill("unity"), label: "Unity", weight: 3 as const, minLevel: 50 };
    // first time: nothing is saved yet, so the AI is asked once and the role is saved
    m.extractRequirements.mockResolvedValue([req]);
    await addDreamCareer(undefined, form({ dream: "Game designer" }));
    expect(m.extractRequirements).toHaveBeenCalledTimes(1);
    expect(m.takeAiQuota).toHaveBeenCalledTimes(1);
    // second time (another user, or after the goal was removed): the saved role is found first
    m.findRoleProfile.mockResolvedValue(jobProfile({ title: "Game designer", requirements: [req] }));
    m.saveJobProfile.mockClear();
    expect(await addDreamCareer(undefined, form({ dream: "Game designer" }))).toEqual({ ok: true, message: c.careers.dream.added });
    expect(m.extractRequirements).toHaveBeenCalledTimes(1);
    expect(m.takeAiQuota).toHaveBeenCalledTimes(1);
    expect(m.saveJobProfile).not.toHaveBeenCalled();
    expect(m.markRoleInterest).toHaveBeenLastCalledWith(USER, JOB, "added");
    // the lookup is for the cleaned title and the guessed level
    expect(m.findRoleProfile).toHaveBeenLastCalledWith({ title: "Game designer", level: "junior" });
  });

  it("still asks the AI for a saved role that has no requirements yet", async () => {
    m.findRoleProfile.mockResolvedValue(jobProfile({ title: "Game designer", requirements: [] }));
    await addDreamCareer(undefined, form({ dream: "Game designer" }));
    expect(m.takeAiQuota).toHaveBeenCalledTimes(1);
    expect(m.extractRequirements).toHaveBeenCalledTimes(1);
  });

  it("a dream that is already one of the person's goals changes nothing, even at the cap", async () => {
    m.findRoleProfile.mockResolvedValue(jobProfile({ title: "Game designer", requirements: [{ skill: normalizeSkill("unity"), label: "Unity", weight: 3, minLevel: 50 }] }));
    m.loadOwnRoles.mockResolvedValue({ roles: Array.from({ length: 12 }, (_, i) => jobProfile({ id: i === 0 ? JOB : `33333333-3333-4333-8333-33333333333${i % 10}` })), chosen: null });
    expect(await addDreamCareer(undefined, form({ dream: "Game designer" }))).toEqual({ ok: true, message: c.careers.dream.added });
    expect(m.takeAiQuota).not.toHaveBeenCalled();
    expect(m.markRoleInterest).not.toHaveBeenCalled();
  });

  it("answers 'not ready' when the role cannot be saved yet", async () => {
    m.saveJobProfile.mockResolvedValue(null);
    expect(await addDreamCareer(undefined, form({ dream: "Game designer" }))).toEqual({ error: c.common.notReady });
    expect(m.markRoleInterest).not.toHaveBeenCalled();
  });
});
