import { beforeEach, describe, expect, it, vi } from "vitest";
import { reviewAttempt, reviewLesson } from "@/app/actions/coach";
import { startInterview } from "@/app/actions/interview";
import { startReviewTest } from "@/app/actions/review";
import { isLearnerRole } from "@/lib/coach/roles";
import { isV3Enabled } from "@/lib/contracts/flags";
import { en } from "@/lib/i18n/dictionaries";
import { requireOnboarded, requireUser } from "@/lib/session";

// Who may use the mentor, the review test and the chapter interview (decided 2026-11-28): young people and
// experienced job seekers, never employers. Each action is called with an id that is not a valid id, so the answer
// shows which check ran last: "unavailable" means the role gate refused, anything else means it let the user in.
// None of these calls can reach the database.

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/mentor", () => ({ generateMentorReview: vi.fn() }));
vi.mock("@/lib/ai/review", () => ({ generateReviewTest: vi.fn() }));
vi.mock("@/lib/ai/usage", () => ({ takeAiQuota: vi.fn() }));
vi.mock("@/lib/contracts/flags", () => ({ isV3Enabled: vi.fn() }));
vi.mock("@/lib/i18n/server", () => ({ getT: async () => ({ lang: "en", t: en }), getLang: async () => "en" }));
vi.mock("@/lib/session", () => ({ requireUser: vi.fn(), requireOnboarded: vi.fn(), getOptionalUser: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => { throw new Error("the database must not be touched"); }) }));

const BAD_ID = "not-an-id";
const from = vi.fn(() => { throw new Error("the database must not be touched"); });

function signInAs(role: string) {
  const session = { supabase: { from }, user: { id: "user-1" }, profile: { role } } as never;
  vi.mocked(requireUser).mockResolvedValue(session);
  vi.mocked(requireOnboarded).mockResolvedValue(session);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isV3Enabled).mockReturnValue(true);
});

describe("isLearnerRole", () => {
  it("accepts young people and experienced job seekers only", () => {
    expect(isLearnerRole("youth")).toBe(true);
    expect(isLearnerRole("experienced")).toBe(true);
    for (const other of ["employer", "admin", "", undefined, null, 1]) expect(isLearnerRole(other)).toBe(false);
  });
});

describe("the mentor (reviewAttempt, reviewLesson)", () => {
  it.each([["reviewAttempt", reviewAttempt], ["reviewLesson", reviewLesson]] as const)("%s refuses an employer before anything else", async (_name, action) => {
    signInAs("employer");
    await expect(action(BAD_ID)).resolves.toEqual({ ok: false, error: en.coach.notAvailable });
    expect(from).not.toHaveBeenCalled();
  });

  it.each(["youth", "experienced"])("lets %s in (the next check, the id, answers instead)", async (role) => {
    signInAs(role);
    await expect(reviewAttempt(BAD_ID)).resolves.toEqual({ ok: false, error: en.coach.notYours });
    await expect(reviewLesson(BAD_ID)).resolves.toEqual({ ok: false, error: en.coach.notYours });
  });
});

describe("the review test (startReviewTest)", () => {
  it("refuses an employer before anything else", async () => {
    signInAs("employer");
    await expect(startReviewTest(BAD_ID)).resolves.toMatchObject({ ok: false, reason: "unavailable" });
    expect(from).not.toHaveBeenCalled();
  });

  it.each(["youth", "experienced"])("lets %s in", async (role) => {
    signInAs(role);
    await expect(startReviewTest(BAD_ID)).resolves.toMatchObject({ ok: false, reason: "notFound" });
  });
});

describe("the chapter interview (startInterview)", () => {
  it("refuses an employer before anything else", async () => {
    signInAs("employer");
    await expect(startInterview(BAD_ID)).resolves.toEqual({ ok: false, error: en.coach.interview.unavailable, reason: "unavailable" });
    expect(from).not.toHaveBeenCalled();
  });

  it.each(["youth", "experienced"])("lets %s in", async (role) => {
    signInAs(role);
    await expect(startInterview(BAD_ID)).resolves.toEqual({ ok: false, error: en.coach.interview.notOwned, reason: "not_owned" });
  });

  it("stays closed while FEATURE_V3 is off, for everyone", async () => {
    vi.mocked(isV3Enabled).mockReturnValue(false);
    signInAs("experienced");
    await expect(startInterview(BAD_ID)).resolves.toEqual({ ok: false, error: en.coach.interview.unavailable, reason: "unavailable" });
  });
});
