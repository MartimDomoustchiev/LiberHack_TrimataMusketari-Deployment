import { describe, expect, it } from "vitest";
import { clampEvidenceLevel, normalizeSkill, skillLevels, type SkillEvidence } from "@/lib/contracts";

describe("skill contracts", () => {
  it.each([
    ["  Public ,  speaking!  ", "public-speaking"],
    ["Работа в екип", "работа-в-екип"],
    ["ReactJS", "react"],
    ["React.js", "react"],
    ["JS", "javascript"],
    ["TS", "typescript"],
    ["UX / UI", "ux-ui"],
    ["UI-UX", "ux-ui"],
    ["UXUI", "ux-ui"],
    ["C++", "c++"],
    ["C#", "c#"],
  ])("normalizes %j to %j", (raw, expected) => {
    expect(normalizeSkill(raw)).toBe(expected);
  });

  it("keeps the highest level for each skill regardless of evidence order", () => {
    const react = normalizeSkill("ReactJS");
    const figma = normalizeSkill("Figma");
    const evidence: SkillEvidence[] = [
      { skill: react, level: 50, source: "linkedin", refId: null },
      { skill: figma, level: 35, source: "lesson", refId: null },
      { skill: react, level: 85, source: "interview", refId: null },
      { skill: react, level: 35, source: "lesson", refId: null },
    ];
    expect(skillLevels(evidence)).toEqual(new Map([[react, 85], [figma, 35]]));
    expect(skillLevels([...evidence].reverse())).toEqual(skillLevels(evidence));
    expect(skillLevels([]).size).toBe(0);
  });

  it.each([[-1, 0], [0, 0], [62.5, 62.5], [100, 100], [101, 100], [NaN, 0], [Infinity, 100]])(
    "clamps evidence level %s to %s",
    (level, expected) => expect(clampEvidenceLevel(level)).toBe(expected),
  );
});
