import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finishExercise } from "@/app/actions/learn-exercise";
import { openLesson } from "@/app/actions/learn-lesson";
import { generateStructured } from "@/lib/ai/claude";
import { isV3Enabled } from "@/lib/contracts/flags";
import { normalizeSkill } from "@/lib/contracts";
import { DICTS } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/session";
import { fallbackLessonContent } from "@/lib/learn/lesson-content";
import type { StoredLessonContent } from "@/lib/learn/content";
import { openModelAnswer, sealModelAnswer, sealTaskGrade } from "@/lib/learn/task-seal";
import { runAsMobile } from "@/lib/mobile-context";
import { match, multi, task, typed } from "./fixtures/v3/exercise-kinds";
import { createAdminClient } from "@/lib/supabase/admin";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/contracts/flags", () => ({ isV3Enabled: vi.fn(() => true) }));
vi.mock("@/lib/i18n/server", () => ({ getT: async () => ({ lang: "en", t: DICTS.en }) }));
vi.mock("@/lib/ai/claude", () => ({ generateStructured: vi.fn() }));
vi.mock("@/lib/openalex", () => ({ getOpenAlex: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const userId = "11111111-1111-4111-8111-111111111111";
const lessonId = "22222222-2222-4222-8222-222222222222";
const previous = "33333333-3333-4333-8333-333333333333";
const next = "44444444-4444-4444-8444-444444444444";
const concepts = [{ tag: "grid", label: "Grid", skill: normalizeSkill("css") }];
const stored = fallbackLessonContent(concepts, "en");

function fakeDatabase({
  errorCode, passed = false, attempted = false, content = stored, concurrent = false,
}: {
  errorCode?: string;
  passed?: boolean;
  attempted?: boolean;
  content?: StoredLessonContent | null;
  concurrent?: boolean;
} = {}) {
  const reads = vi.fn(async (request: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(request));
    const filters = url.searchParams;
    expect(init?.method).not.toBe("PATCH");
    expect(filters.get(url.pathname.endsWith("/path_steps") ? "paths.user_id" : "user_id")).toBe(
      `eq.${userId}`,
    );
    switch (url.pathname.split("/").at(-1)) {
      case "path_lessons":
        if (errorCode) return Response.json({ code: errorCode, message: "schema pending" }, { status: 404 });
        if (filters.get("select") === "lesson_content") return Response.json([{ lesson_content: stored }]);
        if (filters.has("id")) return Response.json([{
          id: lessonId, step_id: "step", title: "Practice layout", concepts, lang: "en",
          lesson_content: content, source_ids: [],
        }]);
        expect(filters.get("path_steps.path_id")).toBe("eq.path");
        return Response.json([
          { id: lessonId, step_id: "step", sort_order: 1, path_steps: { position: 2, chapter_id: "chapter" } },
          { id: next, step_id: "step", sort_order: 2, path_steps: { position: 2, chapter_id: "chapter" } },
          { id: previous, step_id: "older", sort_order: 1, path_steps: { position: 1, chapter_id: "older-chapter" } },
        ]);
      case "path_steps":
        return Response.json([{ id: "step", path_id: "path", chapter_id: "chapter", title: "Style the page", description: "", paths: { dream: "Designer" } }]);
      case "path_chapters":
        expect(filters.get("path_id")).toBe("eq.path");
        return Response.json([{ id: "chapter", title: "Layout", job_level: "junior", sort_order: 2, test_out: false }]);
      case "lesson_attempts":
        return Response.json(attempted ? [{ lesson_id: lessonId, correct: 1, total: 6 }] : []);
      case "lesson_progress":
        return Response.json([{ lesson_id: previous, status: "read" }]);
      case "chapter_interviews":
        expect(filters.get("passed")).toBe("eq.true");
        return Response.json(passed ? [{ chapter_id: "older-chapter" }] : []);
      default:
        throw new Error("Unexpected read");
    }
  });
  const fetch = vi.fn(async (request: RequestInfo | URL, init?: RequestInit) => {
    if (String(request).endsWith("/rpc/take_ai_quota")) {
      expect(JSON.parse(String(init?.body))).toEqual({ p_route: "lesson_v3" });
      return Response.json(true);
    }
    return reads(request, init);
  });
  const writes = vi.fn(async (request: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(request));
    if (url.pathname === "/rest/v1/rpc/finish_v3_exercise") {
      const args = JSON.parse(String(init?.body));
      return Response.json([{ attempt_id: "saved", xp: args.p_xp_first }]);
    }
    expect(url.pathname).toBe("/rest/v1/path_lessons");
    expect(init?.method).toBe("PATCH");
    expect(url.searchParams.get("id")).toBe(`eq.${lessonId}`);
    expect(url.searchParams.get("user_id")).toBe(`eq.${userId}`);
    expect(url.searchParams.get("lesson_content")).toBe("is.null");
    return Response.json(concurrent ? [] : [{ id: lessonId }]);
  });
  const supabase = createClient("https://user.example.invalid", "fake-key", { global: { fetch } });
  const admin = createClient("https://admin.example.invalid", "fake-key", { global: { fetch: writes } });
  type Session = Awaited<ReturnType<typeof requireUser>>;
  vi.mocked(requireUser).mockResolvedValue({
    supabase, user: { id: userId } as Session["user"], profile: { role: "youth" } as Session["profile"],
  });
  vi.mocked(createAdminClient).mockReturnValue(admin);
  return { fetch, writes };
}

const key = "fake-service-role-key";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", key);
});
afterEach(() => vi.unstubAllEnvs());

describe("openLesson", () => {
  it("checks the feature and UUID before reading any rows", async () => {
    const { fetch } = fakeDatabase();
    vi.mocked(isV3Enabled).mockReturnValueOnce(false);
    expect(await openLesson(lessonId)).toMatchObject({ ok: false, reason: "off" });
    expect(await openLesson("invalid")).toMatchObject({ ok: false, reason: "not_found" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(["PGRST205", "42P01"])("reports an unavailable schema for %s", async (errorCode) => {
    fakeDatabase({ errorCode });
    expect(await openLesson(lessonId)).toMatchObject({ ok: false, reason: "not_ready" });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("keeps a lesson locked when the previous lesson was only read", async () => {
    fakeDatabase();
    expect(await openLesson(lessonId)).toMatchObject({ ok: false, reason: "locked" });
    expect(generateStructured).not.toHaveBeenCalled();
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("unlocks after a passed interview and returns ordering and completion from the path", async () => {
    fakeDatabase({ passed: true });
    expect(await openLesson(lessonId)).toMatchObject({
      ok: true, lesson: { id: lessonId, content: stored, pathTitle: "Designer", completed: false, nextLessonId: next },
    });
    fakeDatabase({ attempted: true });
    expect(await openLesson(lessonId)).toMatchObject({ ok: true, lesson: { completed: true } });
  });

  it("uses a guarded service-role write and reads the winner with the user's client", async () => {
    const { fetch, writes } = fakeDatabase({ passed: true, content: null, concurrent: true });
    vi.mocked(generateStructured).mockImplementation(async ({ schema }) => ({
      // the provider schema also asks for a reason per option and a recap
      output: schema.parse({ ...stored, recap: [], exercise: stored.exercise.map((q) => ({ ...q, why: [] })) }), via: "claude", model: "fake",
    }));
    expect(await openLesson(lessonId)).toMatchObject({ ok: true, lesson: { content: stored } });
    expect(writes).toHaveBeenCalledOnce();
    expect(JSON.parse(String(writes.mock.calls[0][1]?.body)).lesson_content.exercise[0].id).toBe("q1");
    const reread = new URL(String(fetch.mock.lastCall?.[0]));
    expect(reread.searchParams.get("id")).toBe(`eq.${lessonId}`);
    expect(reread.searchParams.get("select")).toBe("lesson_content");
  });

  it("writes only an encrypted model answer and removes both representations from the response", async () => {
    const { writes } = fakeDatabase({ passed: true, content: null });
    vi.mocked(generateStructured).mockImplementation(async ({ schema }) => ({
      // the provider schema also asks for a reason per option (empty for the new kinds) and a recap
      output: schema.parse({ ...stored, recap: [], exercise: [...stored.exercise.slice(0, 3), multi, match, task].map((q) => ({ ...q, why: [] })) }),
      via: "claude", model: "fake",
    }));
    const opened = await openLesson(lessonId);
    if (!opened.ok) throw new Error(opened.error);
    const saved = JSON.parse(String(writes.mock.calls[0][1]?.body)).lesson_content;
    const privateTask = saved.exercise.find((question: { kind: string }) => question.kind === "task");
    expect(privateTask).not.toHaveProperty("modelAnswer");
    expect(JSON.stringify(saved)).not.toContain(task.modelAnswer);
    const { sealedModelAnswer, ...publicTask } = privateTask;
    expect(openModelAnswer(sealedModelAnswer, { userId, lessonId, questionId: privateTask.id }, key)).toBe(task.modelAnswer);
    expect(opened.lesson.content.exercise).toContainEqual(publicTask);
    expect(JSON.stringify(opened)).not.toContain(sealedModelAnswer);
  });

  it("keeps the positions and XP aligned when old and new clients open and finish the same lesson", async () => {
    const [first, second, third] = stored.exercise;
    const { modelAnswer, ...publicTask } = task;
    const audience = { userId, lessonId, questionId: task.id };
    const sealedTask = { ...publicTask, sealedModelAnswer: sealModelAnswer(modelAnswer, audience, key) };
    const exercise = [first, multi, second, typed, sealedTask, third];
    const { writes } = fakeDatabase({ passed: true, content: { ...stored, exercise } });
    const mobile = { token: "fake-token", lang: "en" } as const;
    const closedQuestions = [first, second, third];
    const closedAnswers = closedQuestions.map(({ answer }) => answer);
    const openClosed = await runAsMobile({ ...mobile, kinds: "closed" }, () => openLesson(lessonId));
    expect(openClosed).toMatchObject({ ok: true, lesson: { content: { exercise: closedQuestions } } });
    const closed = await runAsMobile({ ...mobile, kinds: "closed" }, () => finishExercise(lessonId, JSON.stringify(closedAnswers)));
    expect(closed).toMatchObject({ ok: true, correct: 3, total: 3, xp: 25 });
    expect(closed.ok && closed.results.map(({ questionId }) => questionId)).toEqual(closedQuestions.map(({ id }) => id));

    const openAll = await runAsMobile({ ...mobile, kinds: "all" }, () => openLesson(lessonId));
    expect(openAll).toMatchObject({ ok: true, lesson: { content: { exercise: [first, multi, second, typed, publicTask, third] } } });
    expect(JSON.stringify(openAll)).not.toMatch(/sealedModelAnswer|modelAnswer/);
    expect(await openLesson(lessonId)).toEqual(openAll);

    const badAnswers = JSON.stringify([first.answer, [0, 0], second.answer, "Git status.", "", third.answer]);
    expect(await finishExercise(lessonId, badAnswers)).toEqual({ ok: false, error: DICTS.en.learn.player.invalidAnswers });
    expect(writes).toHaveBeenCalledTimes(1);

    const answer = "  .cards { display: grid; }  ";
    const answers = JSON.stringify([first.answer, multi.correct, second.answer, "Git status.", answer, third.answer]);
    const seals = JSON.stringify({ [task.id]: sealTaskGrade({ ...audience, answer }, 0.75, key) });
    const all = await runAsMobile({ ...mobile, kinds: "all" }, () => finishExercise(lessonId, answers, seals));
    expect(all).toMatchObject({ ok: true, correct: 6, total: 6, xp: 40 });
    expect(all.ok && all.results.map(({ questionId }) => questionId)).toEqual(exercise.map(({ id }) => id));
    expect(all.ok && all.results.find(({ questionId }) => questionId === task.id)).toEqual({
      chosen: -1, response: answer, correct: true, score: 0.75, questionId: task.id, concept: task.concept,
    });
    expect(JSON.parse(String(writes.mock.calls[1][1]?.body)).p_results).toEqual(all.ok && all.results);

    for (const invalid of [undefined, "{", JSON.stringify({ [task.id]: "forged" }), seals.replace("task", "other"),
      JSON.stringify({ [task.id]: sealTaskGrade({ ...audience, answer: answer.trim() }, 1, key) }),
      JSON.stringify({ [task.id]: sealTaskGrade({ ...audience, answer }, 1, key, Date.now() - 7_200_001) }),
    ]) {
      const withoutGrade = await finishExercise(lessonId, answers, invalid);
      expect(withoutGrade).toMatchObject({ ok: true, correct: 5, total: 5, xp: 35, attemptId: "saved" });
      expect(withoutGrade.ok && withoutGrade.results.some(({ questionId }) => questionId === task.id)).toBe(false);
    }
    expect(generateStructured).not.toHaveBeenCalled();
  });

});
