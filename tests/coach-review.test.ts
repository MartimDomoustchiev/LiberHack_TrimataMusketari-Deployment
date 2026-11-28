import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerReviewQuestion, startReviewTest } from "@/app/actions/review";
import { generateReviewTest } from "@/lib/ai/review";
import { takeAiQuota } from "@/lib/ai/usage";
import {
  buildReviewPlan, gradeReviewAnswer, presentReview, sanitizeReviewDraft, selectReviewConcepts,
  type ReviewAnswer, type ReviewPlan,
} from "@/lib/coach/review";
import { openReviewPlan, sealReviewPlan } from "@/lib/coach/review-storage";
import { isV3Enabled } from "@/lib/contracts/flags";
import { isClosedQuestion } from "@/lib/learn/questions";
import { runAsMobile } from "@/lib/mobile-context";
import { en } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { match, typed } from "./fixtures/v3/exercise-kinds";
import { reviewDatabase, reviewOwnerId } from "./fixtures/v3/review-database";
import {
  cleanAttemptId, reviewAttempt, reviewAttemptId, reviewCreatedAt, reviewLesson, reviewTargets, reviewTestId,
} from "./fixtures/v3/review-lesson";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/review", () => ({ generateReviewTest: vi.fn() }));
vi.mock("@/lib/ai/usage", () => ({ takeAiQuota: vi.fn() }));
vi.mock("@/lib/contracts/flags", () => ({ isV3Enabled: vi.fn() }));
vi.mock("@/lib/i18n/server", () => ({ getT: async () => ({ lang: "en", t: en }) }));
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const tags = ["median", "outlier", "range"];
const targets = reviewTargets("en", tags);
const plan = buildReviewPlan(targets, "en")!;
const testKey = "fictional-local-review-key";

function assess(questions: ReviewPlan, id: string, chosen: number, answers: ReviewAnswer[] = []) {
  return gradeReviewAnswer(questions, answers, id, chosen, reviewCreatedAt);
}

describe("review test rules", () => {
  it("keeps current misses first and adds only unresolved earlier concepts", () => {
    const older = "2026-11-10T12:00:00.000Z";
    const weak = ["mean", "range", "outlier", "range"].map((tag) => ({ tag, at: older }));
    const correct = ["mean", "outlier"].map((concept) => ({
      concept, questionId: "1-first", correct: true, chosen: 0, answeredAt: reviewCreatedAt,
    }));
    expect(selectReviewConcepts([...reviewAttempt, reviewAttempt[0]], weak, correct)).toEqual(tags);
    expect(selectReviewConcepts(reviewAttempt, [{ tag: "mean", at: reviewCreatedAt }], [
      { ...correct[0], answeredAt: older },
    ])).toEqual(["median", "outlier", "mean"]);
    expect(selectReviewConcepts(reviewAttempt, ["a", "b", "c", "d", "e"].map((tag) => ({
      tag, at: older,
    })), [])).toEqual(["median", "outlier", "a", "b", "c", "d"]);
  });

  it("drops forged tags and malformed pairs, including an out-of-range answer and repeated recap", () => {
    const { first, followUp } = plan[0];
    const valid = { concept: "median", first, followUp };
    const invalid = [
      { ...valid, concept: "forged" },
      { ...valid, concept: "outlier", first: { ...first, answer: first.options.length } },
      { ...valid, concept: "range", followUp: { ...followUp, recap: first.recap } },
      { ...valid, concept: "range", first: { ...first, recap: "Only one sentence." } },
      { ...valid, concept: "range", first: { ...first, options: ["One", " one ", "Three"] } },
    ];
    const pairs = sanitizeReviewDraft([...invalid, valid], tags, "en");
    expect([...pairs.keys()]).toEqual(["median"]);
    expect(buildReviewPlan(targets, "en", pairs)?.map(({ concept }) => concept.tag)).toEqual(tags);
  });

  it("accepts localized true/false options and preserves the correct index", () => {
    const { first, followUp } = buildReviewPlan(reviewTargets("bg", tags), "bg")![0];
    const draft = {
      concept: first.concept,
      first: { ...first, kind: "truefalse", options: ["Невярно", "Вярно"], answer: 0 },
      followUp,
    };
    const pairs = sanitizeReviewDraft([draft], tags, "bg");
    expect(pairs.get(first.concept)?.first).toMatchObject({ answer: 0, options: ["Невярно", "Вярно"] });
  });

  it.each(["en", "bg"] as const)("uses exercise recaps and re-asks with rotated options in %s", (lang) => {
    const sources = reviewTargets(lang, tags);
    const fallback = buildReviewPlan(sources, lang)!;
    const [median, outlier] = fallback;
    expect(median.first.recap).toEqual(sources[0].exercise[0].explain);
    expect(median.followUp.prompt).not.toEqual(median.first.prompt);
    expect(outlier.followUp.prompt).toEqual(outlier.first.prompt);
    expect(outlier.followUp.recap).not.toEqual(outlier.first.recap);
    expect(outlier.followUp.options).not.toEqual(outlier.first.options);
    const correctOption = outlier.first.options[outlier.first.answer];
    expect(outlier.followUp.options[outlier.followUp.answer]).toEqual(correctOption);
  });

  it("keeps three primary questions even for one concept, without awarding extra mastery", () => {
    const review = buildReviewPlan(targets.slice(0, 1), "en")!;
    expect(review).toHaveLength(3);
    expect(review.map(({ concept }) => concept.tag)).toEqual(["median", "median", "median"]);
    expect(review.filter(({ graded }) => graded)).toHaveLength(1);
    expect(buildReviewPlan([], "en")).toBeNull();
  });

  it("projects only active questions and preserves the result of a re-answer", () => {
    const { first, followUp } = plan[0];
    const grade = assess(plan, first.id, (first.answer + 1) % first.options.length)!;
    const state = presentReview(plan, [grade.answer], reviewTestId);
    expect(state).toMatchObject({
      status: "question", position: 1, isFollowUp: true, question: { id: followUp.id },
    });
    if (state.status !== "question") throw new Error("Expected a follow-up");
    expect(state.question).not.toHaveProperty("answer");
    expect(state.question).not.toHaveProperty("explain");
    expect(assess(plan, followUp.id, followUp.answer)).toBeNull();
    const replay = assess(plan, first.id, first.answer, [grade.answer]);
    expect(replay).toEqual({ ...grade, isNew: false });
  });
});

describe("review actions", () => {
  let db: ReturnType<typeof reviewDatabase>;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", testKey);
    db = reviewDatabase();
    vi.mocked(isV3Enabled).mockReturnValue(true);
    vi.mocked(requireUser).mockResolvedValue({
      supabase: { from: db.from }, user: { id: reviewOwnerId }, profile: { role: "youth" },
    } as unknown as Awaited<ReturnType<typeof requireUser>>);
    vi.mocked(createAdminClient).mockReturnValue(db as unknown as ReturnType<typeof createAdminClient>);
    vi.mocked(takeAiQuota).mockResolvedValue({ ok: true });
    vi.mocked(generateReviewTest).mockResolvedValue(null);
  });

  afterEach(() => vi.unstubAllEnvs());

  function savedPlan() {
    const row = db.tables.review_tests.find(({ id }) => id === reviewTestId)!;
    const audience = { userId: reviewOwnerId, attemptId: reviewAttemptId };
    return { row, plan: openReviewPlan(String(row.questions), audience, testKey) };
  }

  it("makes one saved test on precisely the two missed tags plus the earlier unresolved tag", async () => {
    const [first, second] = await Promise.all([
      startReviewTest(reviewAttemptId), startReviewTest(reviewAttemptId),
    ]);
    expect(first).toEqual(second);
    expect(await startReviewTest(reviewAttemptId)).toEqual(first);
    expect(first).toMatchObject({ ok: true, state: { status: "question", total: 3 } });
    expect(takeAiQuota).toHaveBeenCalledExactlyOnceWith(expect.anything(), reviewOwnerId, "review", en);
    expect(generateReviewTest).toHaveBeenCalledTimes(1);
    const { row, plan: stored } = savedPlan();
    expect(stored.map(({ concept }) => concept.tag)).toEqual(tags);
    expect(stored.every(({ first, followUp }) => first.recap && followUp.recap !== first.recap)).toBe(true);
    expect(row.questions).toMatch(/^v1\./);
    expect(String(row.questions)).not.toContain(stored[0].first.prompt);
    expect(() => openReviewPlan(String(row.questions), {
      userId: reviewOwnerId, attemptId: cleanAttemptId,
    }, testKey)).toThrow();
    if (!first.ok || first.state.status !== "question") throw new Error("Expected the first question");
    expect(Object.keys(first.state.question).sort()).toEqual([
      "concept", "id", "kind", "options", "prompt", "recap",
    ]);
    expect(first.state.question.options).toEqual(stored[0].first.options);
  });

  it.each(["all", "closed"] as const)("reviews the concept of a missed typed answer with closed questions (%s)", async (kinds) => {
    const lesson = reviewLesson("en");
    const existing = db.tables.path_lessons.find(({ id }) => id === "current-lesson")!;
    const written = { ...typed, concept: "median" };
    existing.lesson_content = { ...lesson, exercise: [written, ...lesson.exercise, { ...match, concept: "outlier" }] };
    db.tables.lesson_attempts.find(({ id }) => id === reviewAttemptId)!.results = [
      { questionId: written.id, concept: "median", chosen: -1, correct: false, response: "wrong answer" },
    ];
    const opened = await runAsMobile({ token: "fake", lang: "en", kinds }, () => startReviewTest(reviewAttemptId));
    expect(opened).toMatchObject({ ok: true, state: { status: "question", question: { kind: "choice", concept: "median" } } });
    expect(savedPlan().plan.every(({ first, followUp }) => isClosedQuestion(first) && isClosedQuestion(followUp))).toBe(true);
    const [sources, results] = vi.mocked(generateReviewTest).mock.calls[0];
    expect(sources.map(({ concept }) => concept.tag)).toContain("median");
    expect(sources[0].exercise.some(({ kind }) => kind === "typed")).toBe(kinds === "all");
    expect(results[0]).toMatchObject({ correct: false, response: "wrong answer" });
  });

  it("resumes a stale reservation from its saved fallback without charging quota", async () => {
    db.tables.review_tests.push({
      id: reviewTestId,
      attempt_id: reviewAttemptId,
      user_id: reviewOwnerId,
      questions: {
        token: "abandoned-reservation",
        expiresAt: 0,
        fallback: sealReviewPlan(plan, { userId: reviewOwnerId, attemptId: reviewAttemptId }, testKey),
      },
      results: null,
    });
    await expect(startReviewTest(reviewAttemptId)).resolves.toEqual({
      ok: true, state: presentReview(plan, [], reviewTestId),
    });
    expect(savedPlan().plan).toEqual(plan);
    expect(takeAiQuota).not.toHaveBeenCalled();
  });

  it("locks concurrent answers and records evidence once per mastered tag", async () => {
    await startReviewTest(reviewAttemptId);
    const { plan: stored } = savedPlan();
    const [median, outlier, range] = stored;
    const wrong = (median.first.answer + 1) % median.first.options.length;
    const [miss, replay] = await Promise.all([
      answerReviewQuestion(reviewTestId, median.first.id, wrong),
      answerReviewQuestion(reviewTestId, median.first.id, median.first.answer),
    ]);
    expect(miss).toEqual(replay);
    expect(miss).toMatchObject({
      ok: true, feedback: { correct: false, chosen: wrong, explanation: median.followUp.recap },
      state: { status: "question", isFollowUp: true },
    });
    if (!miss.ok || miss.state.status !== "question") throw new Error("Expected the follow-up");
    expect(miss.state.question).not.toHaveProperty("answer");
    expect(miss.state.question).not.toHaveProperty("explain");
    expect(await startReviewTest(reviewAttemptId)).toEqual({ ok: true, state: miss.state });

    await answerReviewQuestion(reviewTestId, median.followUp.id, median.followUp.answer);
    await answerReviewQuestion(reviewTestId, outlier.first.id, outlier.first.answer);
    expect(db.insertEvidence).not.toHaveBeenCalled();
    const [completed, finalRetry] = await Promise.all([
      answerReviewQuestion(reviewTestId, range.first.id, range.first.answer),
      answerReviewQuestion(reviewTestId, range.first.id, range.first.answer),
    ]);
    expect(finalRetry).toEqual(completed);
    expect(completed).toMatchObject({
      ok: true, state: { status: "complete", summary: { passed: true, stillWeak: [] } },
    });
    expect(savedPlan().row.passed).toBe(true);
    await answerReviewQuestion(reviewTestId, range.first.id, 0);
    await startReviewTest(reviewAttemptId);
    expect(db.insertEvidence).toHaveBeenCalledExactlyOnceWith(tags.map((tag) => ({
      user_id: reviewOwnerId, skill: "data-literacy", skill_level: 70,
      evidence_source: "review", ref_id: `${reviewTestId}:${tag}`,
    })));
  });

  it("reconciles an ambiguous evidence write and credits only mastered tags", async () => {
    await startReviewTest(reviewAttemptId);
    const { plan: stored } = savedPlan();
    const [median, outlier, range] = stored;
    await answerReviewQuestion(reviewTestId, median.first.id, 0);
    await answerReviewQuestion(reviewTestId, median.followUp.id, 0);
    await answerReviewQuestion(reviewTestId, outlier.first.id, outlier.first.answer);
    db.insertEvidence.mockImplementationOnce((rows) => {
      db.tables.skill_evidence.push(...rows);
      return { data: null, error: { code: "503" } };
    });
    await expect(answerReviewQuestion(reviewTestId, range.first.id, range.first.answer))
      .resolves.toMatchObject({ ok: false, reason: "retry" });
    await expect(startReviewTest(reviewAttemptId)).resolves.toMatchObject({
      ok: true,
      state: { status: "complete", summary: { passed: false, stillWeak: [{ tag: "median" }] } },
    });
    expect(db.insertEvidence).toHaveBeenCalledTimes(1);
    expect(db.tables.skill_evidence.map(({ ref_id }) => ref_id))
      .toEqual([`${reviewTestId}:outlier`, `${reviewTestId}:range`]);
  });

  it("returns a clean run with no test or quota use, and falls back if AI quota is unavailable", async () => {
    expect(await startReviewTest(cleanAttemptId)).toEqual({ ok: true, state: { status: "clean" } });
    expect(takeAiQuota).not.toHaveBeenCalled();
    expect(db.tables.review_tests).toHaveLength(1);

    vi.mocked(takeAiQuota).mockResolvedValue({ ok: false, message: "Quota exhausted" });
    expect(await startReviewTest(reviewAttemptId)).toMatchObject({ ok: true, state: { status: "question" } });
    expect(generateReviewTest).not.toHaveBeenCalled();
    expect(savedPlan().plan).toEqual(plan);
  });

  it.each(["PGRST205", "42P01"])("reports not ready when the schema returns %s", async (code) => {
    db.missing.review_tests = code;
    expect(await startReviewTest(reviewAttemptId)).toMatchObject({ ok: false, reason: "notReady" });
    expect(await answerReviewQuestion(reviewTestId, "1-first", 0)).toMatchObject({
      ok: false, reason: "notReady",
    });
  });

  it("enforces ownership and the feature flag", async () => {
    db.tables.lesson_attempts.find(({ id }) => id === reviewAttemptId)!.user_id = "different-owner";
    expect(await startReviewTest(reviewAttemptId)).toMatchObject({ ok: false, reason: "notFound" });
    expect(await answerReviewQuestion(reviewTestId, "1-first", 0)).toMatchObject({
      ok: false, reason: "notFound",
    });
    vi.mocked(isV3Enabled).mockReturnValue(false);
    expect(await startReviewTest(reviewAttemptId)).toMatchObject({ ok: false, reason: "unavailable" });
    expect(takeAiQuota).not.toHaveBeenCalled();
  });
});
