import { describe, expect, it } from "vitest";
import {
  INTERVIEW_ANSWER_LIMIT, INTERVIEW_FAILURE_REASONS, INTERVIEW_MAX_QUESTIONS, INTERVIEW_MIN_QUESTIONS,
  type InterviewFailureReason,
} from "@/lib/coach/interview";
import { ANSWER_LIMIT, canRetryStart, MAX_QUESTIONS, MIN_QUESTIONS } from "../mobile/src/features/learn/interview/model";

// The phone app cannot import from src/, so mobile/src/features/learn/interview/model.ts repeats the interview limits.
// The server enforces them (answerInterview, finishInterview); if the copies drift, the phone would offer a Send the
// server then refuses, or hide a Finish the server would accept.
describe("the phone's interview limits match the website's", () => {
  it("answer length and the number of questions", () => {
    expect(ANSWER_LIMIT).toBe(INTERVIEW_ANSWER_LIMIT);
    expect(MIN_QUESTIONS).toBe(INTERVIEW_MIN_QUESTIONS);
    expect(MAX_QUESTIONS).toBe(INTERVIEW_MAX_QUESTIONS);
  });
});

// The interview actions say why they refused (`reason`). The phone shows "Try again" only when asking again can help.
// Every reason the website can send needs an explicit decision here: adding a reason there turns this test red until
// someone decides what the phone should offer, instead of the phone silently hiding (or wrongly offering) the button.
describe("the phone decides what to offer for every interview failure reason", () => {
  const retryable: Record<InterviewFailureReason, boolean> = {
    unavailable: false, not_owned: false, locked: false, cooldown: false, passed: false, no_materials: false, quota: false,
    ai_error: true, soon: false, changed: true, incomplete: false, answer_length: false, failed: true,
  };

  it("has a decision for exactly the reasons the website can send", () => {
    expect(Object.keys(retryable).sort()).toEqual([...INTERVIEW_FAILURE_REASONS].sort());
  });

  it.each(INTERVIEW_FAILURE_REASONS)("%s", (reason) => {
    expect(canRetryStart(reason)).toBe(retryable[reason]);
  });
});
