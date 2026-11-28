import { describe, expect, it } from "vitest";
import { compatibility, hasRequirements } from "@/lib/compat/engine";
import { buildSkillProfile } from "@/lib/compat/levels-core";
import {
  EVIDENCE_LEVEL,
  normalizeSkill,
  type JobProfile,
  type SkillEvidence,
  type SkillKey,
} from "@/lib/contracts";

const k = normalizeSkill;
const job = (requirements: JobProfile["requirements"]): Pick<JobProfile, "requirements"> => ({ requirements });
const req = (skill: string, weight: 1 | 2 | 3, minLevel: number, label = skill) => ({ skill: k(skill), label, weight, minLevel });

describe("normalizeSkill", () => {
  it("lowercases, trims and folds common spellings", () => {
    expect(k("  ReactJS ")).toBe("react");
    expect(k("React.js")).toBe("react");
    expect(k("JS")).toBe("javascript");
    expect(k("Node.js")).toBe("node-js");
    expect(k("UI Design")).toBe("ui-design");
    expect(k("Public   Speaking")).toBe("public-speaking");
    expect(k("Работа в екип")).toBe("работа-в-екип");
  });

  it("drops zero-width characters and edge punctuation", () => {
    expect(k("Figma​,")).toBe("figma");
    expect(k("..Python..")).toBe("python");
  });
});

describe("compatibility evidence levels", () => {
  it("keeps the highest level per skill and clamps to 0-100", () => {
    const ev: SkillEvidence[] = [
      { skill: k("react"), level: EVIDENCE_LEVEL.lesson, source: "lesson", refId: null },
      { skill: k("react"), level: EVIDENCE_LEVEL.exercise, source: "exercise", refId: null },
      { skill: k("figma"), level: 400, source: "certificate", refId: null },
      { skill: k("sql"), level: 0, source: "lesson", refId: null },
      { skill: k("css"), level: -5, source: "lesson", refId: null },
    ];
    const { levels } = buildSkillProfile({ evidence: ev, achievementSkills: [], declaredSkills: [] });
    expect(levels.get(k("react"))).toBe(60);
    expect(levels.get(k("figma"))).toBe(100);
    expect(levels.has(k("sql"))).toBe(false);
    expect(levels.has(k("css"))).toBe(false);
  });
});

describe("compatibility", () => {
  const levels = new Map<SkillKey, number>([[k("react"), 60], [k("css"), 30]]);

  it("scores sum(weight * min(have/need, 1)) / sum(weight)", () => {
    // react: 3 * 1 = 3, css: 2 * 0.5 = 1, sql: 1 * 0 = 0  ->  4 / 6
    const c = compatibility(levels, job([req("react", 3, 50), req("css", 2, 60), req("sql", 1, 40)]));
    expect(c.percent).toBe(67);
  });

  it("rises as soon as new evidence is recorded", () => {
    const j = job([req("react", 3, 50), req("sql", 3, 50)]);
    const before = compatibility(levels, j).percent;
    const after = compatibility(new Map([...levels, [k("sql"), 60]]), j).percent;
    expect(before).toBe(50);
    expect(after).toBe(100);
    expect(after).toBeGreaterThan(before);
  });

  it("lists strengths only for skills the person really has, most important first", () => {
    const c = compatibility(levels, job([req("css", 1, 20), req("react", 3, 50), req("sql", 3, 40)]));
    expect(c.strengths.map((s) => s.skill)).toEqual([k("react"), k("css")]);
    expect(c.strengths.every((s) => levels.has(s.skill))).toBe(true);
  });

  it("lists gaps by weighted shortfall", () => {
    const c = compatibility(levels, job([req("css", 1, 80), req("sql", 3, 40), req("docker", 2, 50)]));
    expect(c.gaps.map((g) => g.skill)).toEqual([k("sql"), k("docker"), k("css")]);
    expect(c.gaps[0]).toMatchObject({ have: 0, need: 40, weight: 3 });
  });

  it("counts a skill listed twice once, and never divides by zero", () => {
    const c = compatibility(levels, job([req("react", 3, 50), req("react", 1, 90), req("figma", 1, 0)]));
    // react counts once (3 * 1); figma has no evidence (1 * 0)  ->  3 / 4
    expect(c.percent).toBe(75);
    expect(Number.isFinite(c.percent)).toBe(true);
  });

  it("returns 0 for a job without requirements, and hasRequirements says so", () => {
    expect(compatibility(levels, job([])).percent).toBe(0);
    expect(hasRequirements(job([]))).toBe(false);
    expect(hasRequirements(job([req("react", 3, 50)]))).toBe(true);
  });
});
