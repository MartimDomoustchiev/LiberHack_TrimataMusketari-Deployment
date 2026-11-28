import { describe, expect, it } from "vitest";
import { compatibility, isExternalJobSource, normalizeSkill } from "@/lib/contracts";
import type { JobProfile, Requirement } from "@/lib/contracts";

const react = normalizeSkill("React");
const js = normalizeSkill("JavaScript");
const requirements: Requirement[] = [
  { skill: react, label: "React", weight: 3, minLevel: 60 },
  { skill: js, label: "JavaScript", weight: 1, minLevel: 80 },
];
const job: JobProfile = {
  id: "frontend",
  source: "role",
  title: "Frontend Developer",
  level: "junior",
  company: null,
  city: null,
  url: null,
  requirements,
};

describe("job compatibility", () => {
  it("scores a full match at 100 percent", () => {
    expect(compatibility(new Map([[react, 60], [js, 80]]), job)).toMatchObject({ percent: 100, gaps: [] });
  });

  it("uses the ratio and weight for each skill, using zero for missing skills", () => {
    const result = compatibility(new Map([[react, 30]]), job);
    expect(result).toEqual({
      percent: 37.5,
      strengths: [],
      gaps: [
        { skill: react, label: "React", have: 30, need: 60, weight: 3 },
        { skill: js, label: "JavaScript", have: 0, need: 80, weight: 1 },
      ],
    });
  });

  it("caps each contribution at full credit", () => {
    expect(compatibility(new Map([[react, 100]]), job)?.percent).toBe(75);
  });

  it("gives full credit when a requirement has a zero threshold", () => {
    const zero = { ...job, requirements: [{ ...requirements[0], minLevel: 0 }] };
    expect(compatibility(new Map(), zero)).toEqual({ percent: 100, strengths: [], gaps: [] });
  });

  it("returns null when there are no requirements", () => {
    expect(compatibility(new Map(), { ...job, requirements: [] })).toBeNull();
  });

  it("sorts strengths and gaps by descending weight, then by label", () => {
    const ranked: Requirement[] = [
      { skill: normalizeSkill("zsh"), label: "Zsh", weight: 1, minLevel: 60 },
      { skill: normalizeSkill("sql"), label: "SQL", weight: 3, minLevel: 60 },
      { skill: normalizeSkill("python"), label: "Python", weight: 3, minLevel: 60 },
      { skill: normalizeSkill("css"), label: "CSS", weight: 1, minLevel: 60 },
      { skill: normalizeSkill("vue"), label: "Vue", weight: 3, minLevel: 60 },
      { skill: js, label: "JavaScript", weight: 3, minLevel: 60 },
    ];
    const levels = new Map(ranked.slice(0, 3).map(({ skill }) => [skill, 60]));
    const result = compatibility(levels, { ...job, requirements: ranked });
    expect(result?.strengths.map(({ label }) => label)).toEqual(["Python", "SQL", "Zsh"]);
    expect(result?.gaps.map(({ label }) => label)).toEqual(["JavaScript", "Vue", "CSS"]);
    expect(ranked[0].label).toBe("Zsh");
  });
});

describe("external job source keys", () => {
  it.each(["example.com", "another-site.example", "partner"])("accepts the site key %s", (key) => {
    expect(isExternalJobSource(key)).toBe(true);
  });

  it.each(["", "https://example.com", "example.com/path", "EXAMPLE.com", "a..com", "example.com\n", null])(
    "rejects a malformed site key %j",
    (key) => expect(isExternalJobSource(key)).toBe(false),
  );
});
