import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "./compat-fake-supabase";

vi.mock("server-only", () => ({}));

import { loadSkillLevels, loadSkillProfile } from "@/lib/compat/levels";
import { DECLARED_SKILL_LEVEL, buildSkillProfile, evidenceFromRows } from "@/lib/compat/levels-core";
import { compatibility } from "@/lib/compat/engine";
import { EVIDENCE_LEVEL, normalizeSkill, type JobProfile, type SkillEvidence } from "@/lib/contracts";

const k = normalizeSkill;
const USER = "11111111-1111-4111-8111-111111111111";
const req = (skill: string, weight: 1 | 2 | 3, minLevel: number) => ({ skill: k(skill), label: skill, weight, minLevel });
const job: Pick<JobProfile, "requirements"> = { requirements: [req("react", 3, 50), req("UI Design", 3, 50)] };

describe("buildSkillProfile", () => {
  it("scores achievement skills as achievements and declared skills lower, and the highest level wins", () => {
    const { levels, origins } = buildSkillProfile({
      evidence: [{ skill: k("css"), level: 50, source: "linkedin", refId: null }],
      achievementSkills: ["React", "CSS"],
      declaredSkills: ["react", "Figma", "  "],
    });
    expect(levels.get(k("react"))).toBe(EVIDENCE_LEVEL.achievement); // declared 30 < achievement 55
    expect(origins.get(k("react"))).toBe("achievement");
    expect(levels.get(k("figma"))).toBe(DECLARED_SKILL_LEVEL);
    expect(origins.get(k("figma"))).toBe("declared");
    expect(levels.get(k("css"))).toBe(EVIDENCE_LEVEL.achievement); // 55 beats linkedin 50
    expect(DECLARED_SKILL_LEVEL).toBeLessThan(EVIDENCE_LEVEL.lesson);
  });

  it("normalizes spellings, so 'ReactJS' and 'react' are one skill", () => {
    const { levels } = buildSkillProfile({ evidence: [], achievementSkills: ["ReactJS"], declaredSkills: ["react"] });
    expect(levels.size).toBe(1);
    expect(levels.get(k("react"))).toBe(EVIDENCE_LEVEL.achievement);
  });

  it("a declared skill meets only requirements asked at 30 or lower, and none of the built-in roles' requirements", async () => {
    const { levels, origins } = buildSkillProfile({ evidence: [], achievementSkills: [], declaredSkills: ["react"] });
    expect(origins.get(k("react"))).toBe("declared");
    expect(compatibility(levels, { requirements: [req("react", 3, DECLARED_SKILL_LEVEL)] }).strengths).toHaveLength(1);
    const above = compatibility(levels, { requirements: [req("react", 3, DECLARED_SKILL_LEVEL + 1)] });
    expect(above.strengths).toHaveLength(0);
    expect(above.gaps[0]).toMatchObject({ have: DECLARED_SKILL_LEVEL });
    // the built-in roles ask for more than a claim alone can give, for every skill
    const { FALLBACK_ROLES } = await import("@/lib/career/careers-core");
    for (const role of FALLBACK_ROLES) for (const skill of role.skills) expect(skill.min, `${role.key}/${skill.skill}`).toBeGreaterThan(DECLARED_SKILL_LEVEL);
  });

  it("refuses skill names that are properties of Object, so a declared 'constructor' is not a skill", () => {
    const { levels } = buildSkillProfile({ evidence: [], achievementSkills: ["constructor", "__proto__"], declaredSkills: ["constructor"] });
    for (const key of levels.keys()) expect(typeof key).toBe("string");
    expect(evidenceFromRows([{ skill: "constructor", skill_level: 60, evidence_source: "lesson" }]).every((e) => typeof e.skill === "string")).toBe(true);
  });

  it("drops empty and absurdly long skill names", () => {
    const { levels } = buildSkillProfile({ evidence: [], achievementSkills: ["", "x".repeat(200)], declaredSkills: ["   "] });
    expect(levels.size).toBe(0);
  });
});

describe("evidenceFromRows", () => {
  it("keeps good rows and drops bad skills, levels and sources", () => {
    const rows = [
      { skill: "SQL", skill_level: 60, evidence_source: "exercise", ref_id: "abc" },
      { skill: "css", skill_level: "45", evidence_source: "lesson", ref_id: null },
      { skill: 42, skill_level: 50, evidence_source: "lesson" },
      { skill: "git", skill_level: "high", evidence_source: "lesson" },
      { skill: "docker", skill_level: 50, evidence_source: "made-up" },
      null,
      "junk",
    ];
    const ev = evidenceFromRows(rows);
    expect(ev.map((e) => e.skill)).toEqual([k("sql"), k("css")]);
    expect(ev[0]).toMatchObject({ level: 60, source: "exercise", refId: "abc" });
    expect(ev[1].level).toBe(45);
    expect(evidenceFromRows("not an array")).toEqual([]);
  });
});

describe("loadSkillLevels", () => {
  it("asks only for the user's own rows", async () => {
    const { client, log } = fakeSupabase({
      skill_evidence: { data: [{ skill: "react", skill_level: 60, evidence_source: "exercise", ref_id: null }] },
      profiles: { data: { declared_skills: ["Figma"], skills: ["Figma"] } },
      achievements: { data: [{ skills: ["SQL"] }] },
    });
    const levels = await loadSkillLevels(client, USER);
    expect(levels.get(k("react"))).toBe(60);
    expect(levels.get(k("sql"))).toBe(EVIDENCE_LEVEL.achievement);
    expect(levels.get(k("figma"))).toBe(DECLARED_SKILL_LEVEL);
    const ownFilter = (table: string, col: string) => log.filter((q) => q.table === table).every((q) => q.filters.some(([c, v]) => c === col && v === USER));
    expect(ownFilter("skill_evidence", "user_id")).toBe(true);
    expect(ownFilter("achievements", "user_id")).toBe(true);
    expect(ownFilter("profiles", "id")).toBe(true);
  });

  it("reads the highest levels first, so the 2000-row limit could only cut off the lowest ones", async () => {
    const { client, log } = fakeSupabase({ skill_evidence: { data: [] }, profiles: { data: null }, achievements: { data: [] } });
    await loadSkillLevels(client, USER);
    const read = log.find((q) => q.table === "skill_evidence");
    expect(read?.columns).toBe("skill, skill_level, evidence_source, ref_id");
    expect(read?.order).toEqual([["skill_level", false]]);
    expect(read?.limit).toBe(2000);
  });

  it("falls back to the profile skills before the skill_evidence table exists", async () => {
    const { client } = fakeSupabase({
      skill_evidence: { error: { code: "PGRST205" } },
      profiles: { data: { declared_skills: ["Python"], skills: ["Python"] } },
      achievements: { data: [{ skills: ["HTML"] }] },
    });
    const levels = await loadSkillLevels(client, USER);
    expect(levels.get(k("python"))).toBe(DECLARED_SKILL_LEVEL);
    expect(levels.get(k("html"))).toBe(EVIDENCE_LEVEL.achievement);
  });

  it("derives achievement skills from profile.skills when the achievements cannot be read", async () => {
    const { client } = fakeSupabase({
      skill_evidence: { error: { code: "42P01" } },
      profiles: { data: { declared_skills: ["Python"], skills: ["Python", "Figma"] } },
      achievements: { error: { code: "XX000" } },
    });
    const levels = await loadSkillLevels(client, USER);
    expect(levels.get(k("python"))).toBe(DECLARED_SKILL_LEVEL);
    expect(levels.get(k("figma"))).toBe(EVIDENCE_LEVEL.achievement);
  });

  it("never throws: a missing table, a database error or a thrown network error gives an empty result", async () => {
    const missing = fakeSupabase({}).client;
    expect((await loadSkillLevels(missing, USER)).size).toBe(0);
    const broken = fakeSupabase({ skill_evidence: { throws: true }, profiles: { throws: true }, achievements: { throws: true } }).client;
    expect((await loadSkillLevels(broken, USER)).size).toBe(0);
    const failing = fakeSupabase({ skill_evidence: { error: { code: "XX000" } }, profiles: { error: { code: "XX000" } }, achievements: { error: { code: "XX000" } } }).client;
    expect((await loadSkillProfile(failing, USER)).levels.size).toBe(0);
  });

  it("DONE WHEN: exercise evidence for a gap skill raises the % on the next read", async () => {
    const evidence: unknown[] = [];
    const { client } = fakeSupabase({
      skill_evidence: () => ({ data: [...evidence] }),
      profiles: { data: { declared_skills: ["React"], skills: ["React"] } },
      achievements: { data: [] },
    });

    const first = compatibility(await loadSkillLevels(client, USER), job);
    expect(first.gaps.map((g) => g.skill)).toContain(k("ui-design"));

    // the user finishes an exercise on UI Design: a new skill_evidence row (exercise = 60)
    const exercise: SkillEvidence = { skill: k("UI Design"), level: EVIDENCE_LEVEL.exercise, source: "exercise", refId: "lesson-1" };
    evidence.push({ skill: exercise.skill, skill_level: exercise.level, evidence_source: exercise.source, ref_id: exercise.refId });

    const second = compatibility(await loadSkillLevels(client, USER), job);
    expect(second.percent).toBeGreaterThan(first.percent);
    expect(second.gaps.map((g) => g.skill)).not.toContain(k("ui-design"));
    expect(second.strengths.map((s) => s.skill)).toContain(k("ui-design"));
  });
});
