import { describe, expect, it } from "vitest";
import { normalizeSkill, passesInterview } from "@/lib/contracts";

describe("interview pass rule", () => {
  it.each([
    { scores: [50, 90], expected: true },
    { scores: [70, 70], expected: true },
    { scores: [65, 85], expected: true },
    { scores: [50, 89], expected: false },
    { scores: [49, 100], expected: false },
    { scores: [101], expected: false },
    { scores: [NaN], expected: false },
    { scores: [], expected: false },
  ])("returns $expected for scores $scores", ({ scores, expected }) => {
    expect(passesInterview(scores.map((score, i) => ({ skill: normalizeSkill(`skill ${i}`), score }))))
      .toBe(expected);
  });
});
