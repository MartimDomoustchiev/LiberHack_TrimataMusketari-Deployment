import { describe, expect, it } from "vitest";
import { INTERVIEW_ANSWER_LIMIT, INTERVIEW_MAX_QUESTIONS, INTERVIEW_MIN_QUESTIONS } from "@/lib/coach/interview";
import { ANSWER_LIMIT, MAX_QUESTIONS, MIN_QUESTIONS } from "../mobile/src/features/learn/interview/model";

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
