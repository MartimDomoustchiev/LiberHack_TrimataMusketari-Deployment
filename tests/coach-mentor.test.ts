import { beforeEach, describe, expect, it, vi } from "vitest";
import { runAsMobile } from "@/lib/mobile-context";
import { task, typed } from "./fixtures/v3/exercise-kinds";
import { reviewAttempt, reviewLesson } from "@/app/actions/coach";
import { generateMentorReview } from "@/lib/ai/mentor";
import { takeAiQuota } from "@/lib/ai/usage";
import {
  buildMentorInput,
  fallbackMentorReview,
  pickReviewConcepts,
  reuseAttemptReview,
  sanitizeMentorReview,
} from "@/lib/coach/mentor";
import { isV3Enabled } from "@/lib/contracts/flags";
import { en } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { mentorAiReviewFixture, mentorAttemptFixture, mentorAttemptId } from "./fixtures/v3/mentor-attempt";
import { mentorLessonFixture, mentorLessonId } from "./fixtures/v3/mentor-lesson";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/mentor", () => ({ generateMentorReview: vi.fn() }));
vi.mock("@/lib/ai/usage", () => ({ takeAiQuota: vi.fn() }));
vi.mock("@/lib/contracts/flags", () => ({ isV3Enabled: vi.fn() }));
vi.mock("@/lib/i18n/server", () => ({ getT: async () => ({ lang: "en", t: en }) }));
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const activity = mentorLessonFixture("en");
const exercise = buildMentorInput({ ...activity, attempt: mentorAttemptFixture });

describe("buildMentorInput", () => {
  it("keeps only the most recent ten learner questions and caps each at 300 characters", () => {
    const questions = Array.from({ length: 12 }, (_, index) => ({
      role: "user" as const,
      content: `Question ${index}: ${"x".repeat(400)}`,
    }));
    const input = buildMentorInput({
      ...activity,
      tutorMessages: [
        ...questions,
        { role: "user", content: "  " },
        { role: "assistant", content: "A tutor reply" },
      ],
    });
    expect(input).toMatchObject({ timeSpentS: 247, replays: 2 });
    expect(input.tutorQuestions).toHaveLength(10);
    expect(input.tutorQuestions[0]).toMatch(/^Question 2:/);
    expect(input.tutorQuestions[9]).toMatch(/^Question 11:/);
    expect(input.tutorQuestions.every((question) => question.length === 300)).toBe(true);
    expect(input).not.toHaveProperty("results");
    expect(exercise.results).toEqual(mentorAttemptFixture.results);
  });

  it("bounds the lesson excerpt included in model context", () => {
    const section = { heading: "a".repeat(200), body: "b".repeat(800) };
    const input = buildMentorInput({
      ...activity,
      lesson: { ...activity.lesson, sections: Array(12).fill(section) },
    });
    expect(input.lessonText).toHaveLength(4_000);
    expect(input.lessonText?.split("\n")[0]).toHaveLength(100);
  });
});

describe("sanitizeMentorReview", () => {
  it("drops forged weak-concept tags and limits and deduplicates the review", () => {
    const review = sanitizeMentorReview({
      summary: "S".repeat(500),
      strengths: ["One", "one", " X ", "Y".repeat(150), "Z"],
      weakConcepts: ["forged", "mean", " mean ", "median", "outlier", "another-forgery"],
      nextAction: "A".repeat(250),
    }, activity.lesson.concepts);

    expect(review).toEqual({
      summary: "S".repeat(400),
      strengths: ["One", "X", "Y".repeat(140)],
      weakConcepts: ["mean", "median", "outlier"],
      nextAction: "A".repeat(200),
    });
  });

  it("rejects a review without a concrete next action to display", () => {
    expect(sanitizeMentorReview({
      ...mentorAiReviewFixture.en,
      nextAction: " \n ",
    }, activity.lesson.concepts)).toBeNull();
  });
});

describe("fallbackMentorReview with no AI", () => {
  it.each([
    ["en", "You got 4 of 6 right. Review: Median, Outlier.", "mean"],
    ["bg", "Ти отговори вярно на 4 от 6. Прегледай: Медиана, Нетипична стойност.", "средна стойност"],
  ] as const)("uses recorded exercise results in %s", (lang, summary, strength) => {
    const input = buildMentorInput({ ...mentorLessonFixture(lang), attempt: mentorAttemptFixture });
    const review = fallbackMentorReview(input, lang);
    expect(review.summary).toBe(summary);
    expect(review.weakConcepts).toEqual(["median", "outlier"]);
    expect(review.strengths).toHaveLength(1);
    expect(review.strengths[0].toLowerCase()).toContain(strength);
    expect(review.nextAction).toContain(lang === "bg" ? "Медиана" : "Median");
  });

  it.each([
    ["en", "4 min 7 sec", "Recent tutor questions: 2."],
    ["bg", "4 мин 7 сек", "Скорошни въпроси към помощника: 2."],
  ] as const)("describes the lesson activity in %s before an exercise", (lang, time, questions) => {
    const input = buildMentorInput(mentorLessonFixture(lang));
    const review = fallbackMentorReview(input, lang);
    expect(review.summary).toContain(time);
    expect(review.summary).toContain(questions);
    expect(review.weakConcepts).toEqual([]);
    expect(review.nextAction).toBeTruthy();
  });
});

describe("pickReviewConcepts", () => {
  it("returns missed concepts in question order followed by earlier weak concepts from the step", () => {
    const [mean, median, outlier] = mentorAttemptFixture.results;
    const results = [mean, median, outlier, median];
    expect(pickReviewConcepts(results, ["outlier", "range", "mean", "range"])).toEqual([
      "median", "outlier", "range", "mean",
    ]);
    expect(pickReviewConcepts([mean], [])).toEqual([]);
  });
});

describe("reuseAttemptReview", () => {
  it("generates only when there is no stored review for the attempt", () => {
    expect(reuseAttemptReview(null, exercise)).toBeNull();
    const review = mentorAiReviewFixture.en;
    expect(reuseAttemptReview(review, exercise)).toEqual({ ok: true, source: "ai", review });
  });

  it("retains fallback provenance when an existing review is returned", () => {
    const review = fallbackMentorReview(exercise, "en");
    expect(reuseAttemptReview(review, exercise)).toEqual({ ok: true, source: "fallback", review });
  });
});

describe("mentor actions against fixtures", () => {
  const ownerId = "ce9cc717-b7b3-4324-b8ac-e1a72be7a3e8";
  const insert = vi.fn();
  const read: Record<string, { data: unknown; error: { code: string } | null }> = {};
  const from = vi.fn((table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      limit: () => Promise.resolve(read[table]),
      maybeSingle: () => Promise.resolve(read[table]),
    };
    return query;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isV3Enabled).mockReturnValue(true);
    vi.mocked(requireUser).mockResolvedValue({
      supabase: { from }, user: { id: ownerId }, profile: { role: "youth" },
    } as unknown as Awaited<ReturnType<typeof requireUser>>);
    vi.mocked(createAdminClient).mockReturnValue({
      from: () => ({ insert }),
    } as unknown as ReturnType<typeof createAdminClient>);
    vi.mocked(takeAiQuota).mockResolvedValue({ ok: true });
    vi.mocked(generateMentorReview).mockResolvedValue(null);
    Object.assign(read, {
      lesson_attempts: {
        data: { lesson_id: mentorLessonId, results: mentorAttemptFixture.results },
        error: null,
      },
      path_lessons: {
        data: { concepts: activity.lesson.concepts, lesson_content: activity.lesson },
        error: null,
      },
      mentor_reviews: { data: null, error: null },
      lesson_progress: { data: { time_spent_s: 247, replays: 2 }, error: null },
      tutor_messages: { data: [{ message_content: "Why do we sort first?" }], error: null },
    });
    insert.mockImplementation(async (row) => {
      read.mentor_reviews = { data: row, error: null };
      return { error: null };
    });
  });

  it("persists and reuses the fallback when quota is exhausted", async () => {
    vi.mocked(takeAiQuota).mockResolvedValue({ ok: false, message: "Quota exhausted" });
    const result = await reviewAttempt(mentorAttemptId);

    expect(result).toEqual({ ok: true, source: "fallback", review: fallbackMentorReview(exercise, "en") });
    expect(insert).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      user_id: ownerId, attempt_id: mentorAttemptId, lesson_id: mentorLessonId,
    }));
    expect(await reviewAttempt(mentorAttemptId)).toEqual(result);
    expect(takeAiQuota).toHaveBeenCalledExactlyOnceWith(expect.anything(), ownerId, "mentor", en);
    expect(generateMentorReview).not.toHaveBeenCalled();
  });

  it("preserves written answers for the full mentor view and uses closed results for the old phone", async () => {
    const concept = activity.lesson.concepts[0].tag;
    const written = [
      { questionId: typed.id, concept, chosen: -1, response: "git status", correct: true },
      { questionId: task.id, concept, chosen: -1, response: "SELECT name;", correct: false, score: 0.5 },
    ];
    read.lesson_attempts.data = { lesson_id: mentorLessonId, results: [...mentorAttemptFixture.results, ...written] };
    read.path_lessons.data = {
      concepts: activity.lesson.concepts,
      lesson_content: { ...activity.lesson, exercise: [typed, task] },
    };
    await reviewAttempt(mentorAttemptId);
    expect(vi.mocked(generateMentorReview).mock.calls[0][0].results?.slice(-2)).toEqual(written);

    const olderPhone = await runAsMobile({ token: "fake", lang: "en", kinds: "closed" }, () => reviewAttempt(mentorAttemptId));
    expect(olderPhone).toEqual({ ok: true, source: "fallback", review: fallbackMentorReview(exercise, "en") });
    expect(generateMentorReview).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("shares in-flight work for the same attempt", async () => {
    vi.mocked(generateMentorReview).mockResolvedValue(mentorAiReviewFixture.en);
    const pair = await Promise.all([reviewAttempt(mentorAttemptId), reviewAttempt(mentorAttemptId)]);

    const expected = { ok: true, source: "ai", review: mentorAiReviewFixture.en };
    expect(pair).toEqual([expected, expected]);
    expect(generateMentorReview).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("returns the canonical stored review when another instance wins the insert", async () => {
    const winner = mentorAiReviewFixture.en;
    insert.mockImplementationOnce(async () => {
      read.mentor_reviews = {
        data: {
          summary: winner.summary,
          strengths: winner.strengths,
          weak_concepts: winner.weakConcepts,
          next_action: winner.nextAction,
        },
        error: null,
      };
      return { error: { code: "23505" } };
    });

    expect(await reviewAttempt(mentorAttemptId)).toEqual({ ok: true, source: "ai", review: winner });
  });

  it("returns lesson-only feedback when generation fails, without saving it", async () => {
    // a lesson review has no unique attempt key: saving fallbacks would let repeated calls add rows forever
    const result = await reviewLesson(mentorLessonId);
    expect(result).toMatchObject({
      ok: true,
      source: "fallback",
      review: { summary: expect.stringContaining("Recent tutor questions: 1.") },
    });
    expect(insert).not.toHaveBeenCalled();
  });

  it.each(["PGRST205", "42P01"])("returns unsaved fallback when the schema reports %s", async (code) => {
    read.mentor_reviews = { data: null, error: { code } };
    expect(await reviewAttempt(mentorAttemptId)).toMatchObject({ ok: true, source: "fallback" });
    expect(takeAiQuota).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("localizes feature availability and ownership errors", async () => {
    read.lesson_attempts = { data: null, error: null };
    expect(await reviewAttempt(mentorAttemptId)).toEqual({ ok: false, error: en.coach.notYours });

    vi.mocked(isV3Enabled).mockReturnValue(false);
    expect(await reviewAttempt(mentorAttemptId)).toEqual({ ok: false, error: en.coach.notAvailable });
    expect(takeAiQuota).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });
});
