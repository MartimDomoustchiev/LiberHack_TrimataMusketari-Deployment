import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The phone app's bridge (src/app/api/mobile/[action]/route.ts) for the v3 learning loop: which action each name runs, with
// which arguments, and what the app gets back. The actions themselves are tested in their own files; here they are stubs.

const m = vi.hoisted(() => ({
  createLearningPath: vi.fn(), openLesson: vi.fn(), finishExercise: vi.fn(), markLessonRead: vi.fn(), reviewAttempt: vi.fn(),
  saveVoicePosition: vi.fn(), loadVoicePosition: vi.fn(),
  startReviewTest: vi.fn(), answerReviewQuestion: vi.fn(), startInterview: vi.fn(), answerInterview: vi.fn(), finishInterview: vi.fn(),
  getUser: vi.fn(), gradeTask: vi.fn(),
  changeCompany: vi.fn(), saveListing: vi.fn(), setListingStatus: vi.fn(), deleteListing: vi.fn(),
}));

vi.mock("@/app/actions/learn", () => ({ createLearningPath: m.createLearningPath }));
vi.mock("@/app/actions/learn-lesson", () => ({ openLesson: m.openLesson }));
vi.mock("@/app/actions/learn-task", () => ({ gradeTask: m.gradeTask }));
vi.mock("@/app/actions/learn-exercise", () => ({ finishExercise: m.finishExercise, markLessonRead: m.markLessonRead }));
vi.mock("@/app/actions/learn-progress", () => ({ saveVoicePosition: m.saveVoicePosition, loadVoicePosition: m.loadVoicePosition }));
vi.mock("@/app/actions/coach", () => ({ reviewAttempt: m.reviewAttempt }));
vi.mock("@/app/actions/review", () => ({ startReviewTest: m.startReviewTest, answerReviewQuestion: m.answerReviewQuestion }));
vi.mock("@/app/actions/interview", () => ({
  startInterview: m.startInterview, answerInterview: m.answerInterview, finishInterview: m.finishInterview,
}));
// the actions the bridge already had: only their names matter for loading the route
vi.mock("@/app/actions/achievements", () => ({ addAchievement: vi.fn(), deleteAchievement: vi.fn(), updateAchievement: vi.fn() }));
vi.mock("@/app/actions/listings", () => ({
  addSkillsToPath: vi.fn(), applyToListing: vi.fn(), deleteListing: m.deleteListing, draftCoverLetterAction: vi.fn(), saveListing: m.saveListing,
  setListingStatus: m.setListingStatus, toggleSaved: vi.fn(), withdrawApplication: vi.fn(),
}));
vi.mock("@/app/actions/path", () => ({
  addStep: vi.fn(), deleteStep: vi.fn(), moveStep: vi.fn(), regeneratePath: vi.fn(), translatePathAction: vi.fn(), updateStep: vi.fn(),
}));
vi.mock("@/app/actions/cv", () => ({ generateCvAction: vi.fn(), guidedAnswersAction: vi.fn(), saveCvAction: vi.fn() }));
vi.mock("@/app/actions/network", () => ({ removeConnection: vi.fn(), respondToRequest: vi.fn(), sendConnectionRequest: vi.fn() }));
vi.mock("@/app/actions/social", () => ({ sendMessage: vi.fn() }));
vi.mock("@/app/actions/reports", () => ({ submitReport: vi.fn() }));
vi.mock("@/app/actions/companies", () => ({
  createCompany: vi.fn(), updateCompany: vi.fn(), addCompanyOwner: vi.fn(), removeCompanyOwner: vi.fn(), leaveCompany: vi.fn(),
}));
vi.mock("@/app/actions/profile", () => ({ changeCompany: m.changeCompany, changeName: vi.fn(), completeOnboarding: vi.fn(), updateDiscoverable: vi.fn(), updateSettings: vi.fn() }));
vi.mock("@/app/actions/account", () => ({ removeAvatar: vi.fn(), uploadAvatar: vi.fn() }));
vi.mock("@/app/actions/quiz", () => ({ finishLesson: vi.fn(), startLesson: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/mobile-context", async (load) => {
  const actual = await load<typeof import("@/lib/mobile-context")>();
  return { ...actual, runAsMobile: vi.fn(actual.runAsMobile) };
});
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser: m.getUser } }) }));

import { runAsMobile } from "@/lib/mobile-context";
import * as route from "@/app/api/mobile/[action]/route";

const LESSON = "0f8b3c2e-1111-4222-8333-444455556666";

async function call(action: string, fields: Record<string, string> = {}, headers: Record<string, string> = { authorization: "Bearer token" }) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  const request = new NextRequest(`http://localhost/api/mobile/${action}`, { method: "POST", headers, body });
  const response = await route.POST(request, { params: Promise.resolve({ action }) } as never);
  return { status: response.status, body: await response.json() as Record<string, unknown>, headers: response.headers };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
});

describe("the bridge's v3 learning actions", () => {
  it.each([
    { ok: true, message: "Your path is ready." },
    { error: "The AI is busy. Your current path stays as it is." },
  ])("createLearningPath forwards the dream field and returns %j", async (result) => {
    const dream = "графичен дизайнер";
    m.createLearningPath.mockResolvedValue(result);
    const reply = await call("createLearningPath", { dream });
    expect(m.createLearningPath).toHaveBeenCalledExactlyOnceWith(undefined, expect.any(FormData));
    expect(m.createLearningPath.mock.calls[0][1].get("dream")).toBe(dream);
    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({ ok: true, result });
  });

  it("createLearningPath requires a token before the action runs", async () => {
    const reply = await call("createLearningPath", { dream: "Designer" }, {});
    expect(reply).toMatchObject({ status: 401, body: { error: "unauthorized" } });
    expect(m.createLearningPath).not.toHaveBeenCalled();
  });

  it("openLesson runs the website's action for the lesson id and returns its answer, including the reason", async () => {
    m.openLesson.mockResolvedValue({ ok: false, reason: "locked", error: "Finish the lesson before." });
    const reply = await call("openLesson", { lesson_id: LESSON });
    expect(m.openLesson).toHaveBeenCalledExactlyOnceWith(LESSON);
    expect(reply).toMatchObject({ status: 200, body: { ok: true, result: { ok: false, reason: "locked", error: "Finish the lesson before." } } });
    expect(reply.headers.get("cache-control")).toBe("no-store");
  });

  it("openLesson cuts the id to 60 characters and trims it, like every other id on the bridge", async () => {
    m.openLesson.mockResolvedValue({ ok: false, reason: "not_found", error: "x" });
    await call("openLesson", { lesson_id: `  ${"a".repeat(80)}  ` });
    expect(m.openLesson).toHaveBeenCalledWith("a".repeat(60));
    await call("openLesson", {});
    expect(m.openLesson).toHaveBeenLastCalledWith("");
  });

  it("negotiates the exercise kinds from the exact version header and allows the header through CORS", async () => {
    for (const [header, kinds] of [[undefined, "closed"], ["1", "closed"], ["2", "all"]] as const) {
      const headers: Record<string, string> = { authorization: "Bearer token", "x-lang": "en" };
      if (header) headers["x-question-kinds"] = header;
      await call("openLesson", { lesson_id: LESSON }, headers);
      expect(runAsMobile).toHaveBeenLastCalledWith({ token: "token", lang: "en", kinds }, expect.any(Function));
    }
    expect(route.OPTIONS().headers.get("access-control-allow-headers")).toContain("x-question-kinds");
  });

  it("finishExercise passes optional seals and all 6000 answer characters, and refuses oversized input without truncating it", async () => {
    m.finishExercise.mockResolvedValue({ ok: true, attemptId: "att-1", correct: 1, total: 1, xp: 5, results: [] });
    const oldAnswers = "[1,2,3]";
    await call("finishExercise", { lesson_id: LESSON, answers: oldAnswers });
    expect(m.finishExercise).toHaveBeenCalledExactlyOnceWith(LESSON, oldAnswers, undefined);

    const answers = '[0, [1, 2], "git status"]'.padEnd(6000);
    const seals = '{"task":"signed"}';
    await call("finishExercise", { lesson_id: LESSON, answers, seals });
    expect(m.finishExercise).toHaveBeenLastCalledWith(LESSON, answers, seals);
    await call("finishExercise", { lesson_id: LESSON, answers: answers + " ", seals });
    expect(m.finishExercise).toHaveBeenLastCalledWith(LESSON, "", seals);
  });

  it("gradeTask forwards the ids and the entire text to the action and returns its seal", async () => {
    const answer = `  ${"а".repeat(1500)}  `;
    const grade = { criteria: [{ text: "Uses Grid", met: true }], score: 1, feedback: "Good.", modelAnswer: "Sample." };
    m.gradeTask.mockResolvedValue({ ok: true, grade, seal: "signed" });
    expect(await call("gradeTask", { lesson_id: LESSON, question_id: "task-1", answer }))
      .toMatchObject({ status: 200, body: { ok: true, result: { ok: true, grade, seal: "signed" } } });
    expect(m.gradeTask).toHaveBeenCalledExactlyOnceWith(LESSON, "task-1", answer);
    expect((await call("gradeTask", {}, {})).status).toBe(401);
    expect(m.gradeTask).toHaveBeenCalledTimes(1);
  });

  it("markLessonRead turns the fields into numbers; anything that is not a number reaches the action as NaN, which it refuses", async () => {
    m.markLessonRead.mockResolvedValue({ ok: true });
    await call("markLessonRead", { lesson_id: LESSON, time_spent_s: "125", replays: "0" });
    expect(m.markLessonRead).toHaveBeenLastCalledWith(LESSON, 125, 0);
    await call("markLessonRead", { lesson_id: LESSON, time_spent_s: "abc", replays: "2" });
    expect(m.markLessonRead).toHaveBeenLastCalledWith(LESSON, Number.NaN, 2);
    await call("markLessonRead", { lesson_id: LESSON });
    expect(m.markLessonRead).toHaveBeenLastCalledWith(LESSON, 0, 0);
  });

  it("reviewAttempt takes the attempt id", async () => {
    m.reviewAttempt.mockResolvedValue({ ok: true, source: "ai", review: { summary: "Good." } });
    const reply = await call("reviewAttempt", { attempt_id: "att-1" });
    expect(m.reviewAttempt).toHaveBeenCalledExactlyOnceWith("att-1");
    expect(reply.body).toMatchObject({ ok: true, result: { ok: true, review: { summary: "Good." } } });
  });

  it("saves the parsed voice position and loads it by lesson id", async () => {
    const position = { mode: "exercise", sectionId: "q2", charIndex: 14, questionId: "q2" };
    m.saveVoicePosition.mockResolvedValue({ ok: true });
    m.loadVoicePosition.mockResolvedValue({ ok: true, position });
    expect(await call("saveVoicePosition", { lesson_id: ` ${LESSON} `, position: JSON.stringify(position) }))
      .toMatchObject({ status: 200, body: { ok: true, result: { ok: true } } });
    expect(m.saveVoicePosition).toHaveBeenCalledExactlyOnceWith(LESSON, position);
    expect(await call("loadVoicePosition", { lesson_id: LESSON }))
      .toMatchObject({ status: 200, body: { ok: true, result: { ok: true, position } } });
    expect(m.loadVoicePosition).toHaveBeenCalledExactlyOnceWith(LESSON);
  });

  it("passes invalid JSON to saveVoicePosition as an invalid position without crashing", async () => {
    m.saveVoicePosition.mockResolvedValue({ ok: false });
    expect(await call("saveVoicePosition", { lesson_id: LESSON, position: '{"mode":' }))
      .toMatchObject({ status: 200, body: { ok: true, result: { ok: false } } });
    expect(m.saveVoicePosition).toHaveBeenCalledExactlyOnceWith(LESSON, null);
  });

  it("voice position actions require a token", async () => {
    for (const action of ["saveVoicePosition", "loadVoicePosition"]) {
      expect(await call(action, { lesson_id: LESSON }, {}))
        .toMatchObject({ status: 401, body: { error: "unauthorized" } });
    }
    expect(m.saveVoicePosition).not.toHaveBeenCalled();
    expect(m.loadVoicePosition).not.toHaveBeenCalled();
  });

  it("nothing runs without a valid token", async () => {
    expect((await call("openLesson", { lesson_id: LESSON }, {})).status).toBe(401);
    m.getUser.mockResolvedValue({ data: { user: null }, error: { message: "expired" } });
    expect((await call("finishExercise", { lesson_id: LESSON, answers: "[]" })).status).toBe(401);
    for (const action of [m.openLesson, m.finishExercise, m.markLessonRead, m.reviewAttempt]) expect(action).not.toHaveBeenCalled();
  });

  it("an action that throws is a server error, not a crash with details", async () => {
    m.openLesson.mockRejectedValue(new Error("secret detail"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reply = await call("openLesson", { lesson_id: LESSON });
    expect(reply).toMatchObject({ status: 500, body: { error: "server_error" } });
    expect(JSON.stringify(reply.body)).not.toContain("secret detail");
  });

  it("only listed actions can be called", async () => {
    for (const action of ["educateMeForJob", "constructor", "__proto__"]) {
      expect((await call(action)).status, action).toBe(404);
    }
  });

  it("allows up to three minutes to create a learning path", () => {
    expect(route.maxDuration).toBe(180);
  });

  it("startReviewTest and answerReviewQuestion pass ids and the chosen option; a bad choice reaches the action as NaN", async () => {
    m.startReviewTest.mockResolvedValue({ ok: true });
    await call("startReviewTest", { attempt_id: "att-1" });
    expect(m.startReviewTest).toHaveBeenCalledExactlyOnceWith("att-1");

    m.answerReviewQuestion.mockResolvedValue({ ok: true });
    await call("answerReviewQuestion", { review_test_id: "rev-1", question_id: "3-follow-up", chosen: "2" });
    expect(m.answerReviewQuestion).toHaveBeenLastCalledWith("rev-1", "3-follow-up", 2);
    await call("answerReviewQuestion", { review_test_id: "rev-1", question_id: "x".repeat(40), chosen: "abc" });
    expect(m.answerReviewQuestion).toHaveBeenLastCalledWith("rev-1", "x".repeat(20), Number.NaN);
  });

  it("the interview actions take the chapter or session id; an answer is passed exactly as typed so the action can refuse a too long one", async () => {
    m.startInterview.mockResolvedValue({ ok: true });
    await call("startInterview", { chapter_id: "chap-1" });
    expect(m.startInterview).toHaveBeenCalledExactlyOnceWith("chap-1");

    m.answerInterview.mockResolvedValue({ ok: true });
    const long = ` ${"а".repeat(1700)} `;
    await call("answerInterview", { session_id: "ses-1", answer: long, question_number: "4" });
    expect(m.answerInterview).toHaveBeenLastCalledWith("ses-1", long, 4);
    await call("answerInterview", { session_id: "ses-1", question_number: "x" });
    expect(m.answerInterview).toHaveBeenLastCalledWith("ses-1", "", Number.NaN);

    m.finishInterview.mockResolvedValue({ ok: true });
    await call("finishInterview", { session_id: "ses-1" });
    expect(m.finishInterview).toHaveBeenCalledExactlyOnceWith("ses-1");
  });

  it("the review and interview actions need a token too", async () => {
    for (const action of ["startReviewTest", "answerReviewQuestion", "startInterview", "answerInterview", "finishInterview"]) {
      expect((await call(action, {}, {})).status, action).toBe(401);
    }
    for (const stub of [m.startReviewTest, m.answerReviewQuestion, m.startInterview, m.answerInterview, m.finishInterview]) {
      expect(stub).not.toHaveBeenCalled();
    }
  });
});

describe("the bridge's \"My company\" actions", () => {
  const LISTING = "0f8b3c2e-aaaa-4222-8333-444455556666";

  it("changeCompany forwards the form and returns the website's own answer", async () => {
    m.changeCompany.mockResolvedValue({ ok: true, message: "Company saved." });
    const reply = await call("changeCompany", { company_name: "Acme Studio" });
    expect(m.changeCompany).toHaveBeenCalledExactlyOnceWith(undefined, expect.any(FormData));
    expect(m.changeCompany.mock.calls[0][1].get("company_name")).toBe("Acme Studio");
    expect(reply).toMatchObject({ status: 200, body: { ok: true, result: { ok: true, message: "Company saved." } } });
  });

  it("saveListing passes every field to the website's action, which does the checks", async () => {
    m.saveListing.mockResolvedValue({ error: "Give the listing a title." });
    const fields = { title: "Junior designer", category: "design", kind: "job", paid: "on", description: "x".repeat(40), id: LISTING };
    const reply = await call("saveListing", fields);
    const form = m.saveListing.mock.calls[0][1] as FormData;
    for (const [key, value] of Object.entries(fields)) expect(form.get(key)).toBe(value);
    expect(reply.body).toEqual({ ok: true, result: { error: "Give the listing a title." } });
  });

  it("a saved listing comes back as the website's redirect, which the app reads", async () => {
    const { redirect } = await import("next/navigation");
    m.saveListing.mockImplementation(async () => redirect("/company?notice=published"));
    const reply = await call("saveListing", { title: "Junior designer" });
    expect(reply.body).toEqual({ ok: true, redirect: "/company?notice=published" });
  });

  it("setListingStatus opens only on the exact word open and closes on anything else", async () => {
    const { redirect } = await import("next/navigation");
    m.setListingStatus.mockImplementation(async () => redirect("/company?notice=closed"));
    await call("setListingStatus", { id: LISTING, status: "open" });
    expect(m.setListingStatus).toHaveBeenLastCalledWith(LISTING, "open");
    await call("setListingStatus", { id: LISTING, status: "OPEN" });
    expect(m.setListingStatus).toHaveBeenLastCalledWith(LISTING, "closed");
    await call("setListingStatus", { id: LISTING });
    expect(m.setListingStatus).toHaveBeenLastCalledWith(LISTING, "closed");
  });

  it("deleteListing takes the id, trimmed and cut like every other id", async () => {
    const { redirect } = await import("next/navigation");
    m.deleteListing.mockImplementation(async () => redirect("/company?notice=deleted"));
    const reply = await call("deleteListing", { id: `  ${LISTING}  ` });
    expect(m.deleteListing).toHaveBeenCalledExactlyOnceWith(LISTING);
    expect(reply.body).toEqual({ ok: true, redirect: "/company?notice=deleted" });
  });

  it("all four need a token", async () => {
    for (const action of ["changeCompany", "saveListing", "setListingStatus", "deleteListing"]) {
      expect((await call(action, {}, {})).status, action).toBe(401);
    }
    for (const stub of [m.changeCompany, m.saveListing, m.setListingStatus, m.deleteListing]) expect(stub).not.toHaveBeenCalled();
  });
});
