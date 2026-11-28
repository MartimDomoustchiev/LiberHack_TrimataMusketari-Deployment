import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateMentorReview } from "@/lib/ai/mentor";
import { generateReviewTest } from "@/lib/ai/review";
import { isInLanguage, replyLanguageRules } from "@/lib/coach/language";
import { buildMentorInput } from "@/lib/coach/mentor";
import { mentorAiReviewFixture, mentorAttemptFixture } from "./fixtures/v3/mentor-attempt";
import { mentorLessonFixture } from "./fixtures/v3/mentor-lesson";
import { reviewAttempt, reviewTargets } from "./fixtures/v3/review-lesson";

const { generateText } = vi.hoisted(() => ({ generateText: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("ai", async (load) => ({ ...(await load<typeof import("ai")>()), generateText }));
// Two fixture models, so a wrong-language reply from the first one can fall through to the second.
vi.mock("@/lib/ai/model", () => ({
  withModelFallback: async (run: (model: string, signal: AbortSignal) => Promise<unknown>) => {
    let last: unknown;
    for (const model of ["first", "second"]) {
      try {
        return await run(model, new AbortController().signal);
      } catch (error) {
        last = error;
      }
    }
    throw last;
  },
}));

beforeEach(() => generateText.mockReset());

const mentorInput = buildMentorInput({ ...mentorLessonFixture("en"), attempt: mentorAttemptFixture });

describe("isInLanguage", () => {
  it("accepts English and Bulgarian prose in their own language", () => {
    expect(isInLanguage(mentorAiReviewFixture.en.summary, "en")).toBe(true);
    expect(isInLanguage(mentorAiReviewFixture.bg.summary, "bg")).toBe(true);
  });

  it("rejects prose in the other language", () => {
    expect(isInLanguage(mentorAiReviewFixture.bg.summary, "en")).toBe(false);
    expect(isInLanguage(mentorAiReviewFixture.en.summary, "bg")).toBe(false);
  });

  it("accepts Bulgarian prose that keeps English technical terms", () => {
    const text = "Ти използва semantic HTML правилно, но провери отново кога да сложиш <main> вместо <div>.";
    expect(isInLanguage(text, "bg")).toBe(true);
  });

  it("does not judge text that is too short", () => {
    expect(isInLanguage("Добре.", "en")).toBe(true);
    expect(isInLanguage("OK", "bg")).toBe(true);
  });
});

describe("replyLanguageRules", () => {
  it("sends the informal „ти“ rule only for Bulgarian", () => {
    expect(replyLanguageRules("bg").join(" ")).toContain("„ти“");
    expect(replyLanguageRules("en").join(" ")).not.toMatch(/„ти“|Bulgarian,? use/);
    expect(replyLanguageRules("en").join(" ")).toContain("English only");
  });
});

describe("mentor reply language", () => {
  it("falls through to the next model when the first answers in Bulgarian for an English learner", async () => {
    generateText
      .mockResolvedValueOnce({ output: mentorAiReviewFixture.bg })
      .mockResolvedValueOnce({ output: mentorAiReviewFixture.en });
    const review = await generateMentorReview(mentorInput, "en");
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(review?.summary).toBe(mentorAiReviewFixture.en.summary);
  });

  it("returns null, so the caller uses its fallback, when every model answers in the wrong language", async () => {
    generateText.mockResolvedValue({ output: mentorAiReviewFixture.bg });
    await expect(generateMentorReview(mentorInput, "en")).resolves.toBeNull();
  });

  it("does not send the Bulgarian „ти“ rule in an English prompt", async () => {
    generateText.mockResolvedValue({ output: mentorAiReviewFixture.en });
    await generateMentorReview(mentorInput, "en");
    expect(generateText.mock.calls[0][0].system).not.toContain("„ти“");
    expect(generateText.mock.calls[0][0].system).toContain("English only");
  });

  it("keeps Bulgarian replies for Bulgarian learners", async () => {
    generateText.mockResolvedValue({ output: mentorAiReviewFixture.bg });
    const review = await generateMentorReview(mentorInput, "bg");
    expect(review?.summary).toBe(mentorAiReviewFixture.bg.summary);
    expect(generateText.mock.calls[0][0].system).toContain("„ти“");
  });
});

describe("mentor score", () => {
  it("gives the model the server-counted score instead of letting it count", async () => {
    generateText.mockResolvedValue({ output: mentorAiReviewFixture.en });
    await generateMentorReview(mentorInput, "en");
    const sent = JSON.parse(generateText.mock.calls[0][0].prompt);
    expect(sent.score).toEqual({ correct: 4, total: 6 });
    expect(generateText.mock.calls[0][0].system).toContain("copy score.correct and score.total exactly");
  });

  it("sends written responses as text and closed answers as indexes", async () => {
    generateText.mockResolvedValue({ output: mentorAiReviewFixture.en });
    const concept = mentorInput.concepts[0].tag;
    await generateMentorReview({
      ...mentorInput,
      results: [
        { questionId: "closed", concept, chosen: 0, correct: true },
        { questionId: "typed", concept, chosen: -1, response: "git status", correct: true },
        { questionId: "task", concept, chosen: -1, response: "SELECT employee_id;", score: 0.5, correct: false },
      ],
    }, "en");
    expect(JSON.parse(generateText.mock.calls[0][0].prompt).results).toEqual([
      { questionId: "closed", concept, chosen: 0, correct: true },
      { questionId: "typed", concept, response: "git status", correct: true },
      { questionId: "task", concept, response: "SELECT employee_id;", score: 0.5, correct: false },
    ]);
  });

  it("sends no score when there was no exercise", async () => {
    generateText.mockResolvedValue({ output: mentorAiReviewFixture.en });
    await generateMentorReview(buildMentorInput(mentorLessonFixture("en")), "en");
    expect(JSON.parse(generateText.mock.calls[0][0].prompt).score).toBeUndefined();
  });
});

describe("review test language", () => {
  const question = (prompt: string, recap: string, explain: string) => ({
    kind: "choice", prompt, options: ["2", "3", "10"], answer: 1, recap, explain,
  });
  const bgPair = {
    concept: "median",
    first: question("Коя е медианата на 2, 3 и 10 минути?", "Медианата е средната стойност в подредения списък.", "Подредени, в средата стои 3."),
    followUp: question("Коя стойност е в средата на 2, 3 и 10?", "Подреди числата и виж кое е по средата.", "Средното число в реда е 3."),
  };

  it("rejects a Bulgarian review for an English learner", async () => {
    generateText.mockResolvedValue({ output: { pairs: [bgPair] } });
    await expect(generateReviewTest(reviewTargets("en", ["median"]), reviewAttempt, "en")).resolves.toBeNull();
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it("sends the language rules without the „ти“ rule in English", async () => {
    generateText.mockResolvedValue({ output: { pairs: [] } });
    await generateReviewTest(reviewTargets("en", ["median"]), reviewAttempt, "en");
    expect(generateText.mock.calls[0][0].system).not.toContain("„ти“");
    expect(generateText.mock.calls[0][0].system).toContain("English only");
  });
});
