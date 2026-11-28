import { describe, expect, it, vi } from "vitest";
import { buildReviewPlan, gradeReviewAnswer, presentReview, type ReviewAnswer } from "@/lib/coach/review";
import { readAnswerResult, readReviewState, readStartResult } from "../mobile/src/features/learn/review/model";
import { reviewCreatedAt, reviewTargets, reviewTestId } from "./fixtures/v3/review-lesson";

vi.mock("server-only", () => ({}));

// The phone app cannot import from src/, so mobile/src/features/learn/review/model.ts reads the review state by hand.
// This feeds it what the website's own code produces (after a JSON round trip, like the bridge), so a change to
// ReviewState, PublicReviewQuestion or ReviewFeedback that the phone cannot read turns this red instead of showing
// the phone's fallback text.
const wire = (value: unknown) => JSON.parse(JSON.stringify(value));

describe("the phone reads what the review actions produce", () => {
  for (const lang of ["en", "bg"] as const) {
    it(`walks a whole ${lang} review: right answers, wrong answers with their follow-ups, and the summary`, () => {
      const plan = buildReviewPlan(reviewTargets(lang, ["median", "outlier", "range"]), lang)!;
      let answers: ReviewAnswer[] = [];
      const sawFollowUp: boolean[] = [];
      for (let step = 0; step < 30; step++) {
        const state = presentReview(plan, answers, reviewTestId);
        expect(readStartResult(wire({ ok: true, state })), JSON.stringify(state)).not.toBeNull();
        if (state.status !== "question") return expect(sawFollowUp).toContain(true);
        const { options } = state.question;
        const grade = (chosen: number) => gradeReviewAnswer(plan, answers, state.question.id, chosen, reviewCreatedAt)!;
        // answer wrong on even steps and right on odd ones
        const pick = options.map((_, chosen) => grade(chosen)).find(({ answer }) => answer.correct === (step % 2 === 1))!;
        const next = presentReview(plan, [...answers, pick.answer], reviewTestId);
        const read = readAnswerResult(wire({ ok: true, state: next, feedback: pick.feedback }), { reviewTestId, optionCount: options.length });
        expect(read, JSON.stringify(next)).not.toBeNull();
        if (read!.state.status === "question") sawFollowUp.push(read!.state.isFollowUp);
        answers = [...answers, pick.answer];
      }
      throw new Error("the review never finished");
    });
  }

  it("reads a clean run", () => {
    expect(readReviewState(wire({ status: "clean" }))).toEqual({ status: "clean" });
  });
});
