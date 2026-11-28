import { describe, expect, it } from "vitest";
import { INTERVIEW_FAILURE_REASONS, interviewGateReason, type InterviewGateState } from "@/lib/coach/interview";

// A refused interview action says why (`reason`) next to the text. The gate is the part that decides "locked", "cooldown",
// "passed" and "not yours"; every other gate state is not a refusal reason of its own.
describe("interviewGateReason", () => {
  const states: [InterviewGateState, string][] = [
    [{ kind: "not_owned" }, "not_owned"],
    [{ kind: "locked", stepsLeft: 2 }, "locked"],
    [{ kind: "cooldown", retryAt: 1 }, "cooldown"],
    [{ kind: "passed" }, "passed"],
    [{ kind: "ready" }, "failed"],
    [{ kind: "active" }, "failed"],
    [{ kind: "soon" }, "failed"],
    [{ kind: "error" }, "failed"],
  ];

  it.each(states)("%j gives %s", (state, reason) => {
    expect(interviewGateReason(state)).toBe(reason);
  });

  it("only ever gives a reason from the published list", () => {
    for (const [state] of states) expect(INTERVIEW_FAILURE_REASONS).toContain(interviewGateReason(state));
  });
});
