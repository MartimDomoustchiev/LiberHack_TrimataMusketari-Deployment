import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EVIDENCE_LEVEL, emptyProfileFacts, normalizeSkill, skillLevels, type ProfileFacts } from "@/lib/compat/contracts-shim";
import { LINKEDIN_MAX_LEVEL, factsToEvidence, linkedinLevel, yearsMentioning } from "@/lib/linkedin/facts-to-evidence";
import { factsFromActorItems } from "@/lib/linkedin/parse";

const NOW = new Date("2026-06-15T12:00:00Z");

const facts = (partial: Partial<ProfileFacts>): ProfileFacts => ({ ...emptyProfileFacts(), ...partial });
const job = (title: string, from: string | null, to: string | null, description = "") => ({ title, company: "Example Ltd", from, to, description });
const levelOf = (f: ProfileFacts, skill: string) => factsToEvidence(f, NOW).find((e) => e.skill === normalizeSkill(skill))?.level;

describe("linkedinLevel: base 50, raised by years and endorsements, never above 80", () => {
  it("starts at the table's LinkedIn level", () => {
    expect(EVIDENCE_LEVEL.linkedin).toBe(50);
    expect(linkedinLevel(0, 0)).toBe(50);
  });

  it("rises with years of matching experience (+5 a year, at most +20)", () => {
    expect(linkedinLevel(1, 0)).toBe(55);
    expect(linkedinLevel(2, 0)).toBe(60);
    expect(linkedinLevel(4, 0)).toBe(70);
    expect(linkedinLevel(40, 0)).toBe(70);
  });

  it("rises with endorsements (at most +10)", () => {
    expect(linkedinLevel(0, 1)).toBe(52);
    expect(linkedinLevel(0, 3)).toBe(54);
    expect(linkedinLevel(0, 7)).toBe(56);
    expect(linkedinLevel(0, 31)).toBe(60);
    expect(linkedinLevel(0, 1_000_000)).toBe(60);
  });

  it("never goes above 80, whatever the input, and never below 50", () => {
    expect(linkedinLevel(40, 1_000_000)).toBe(80);
    expect(linkedinLevel(1e9, 1e12)).toBe(LINKEDIN_MAX_LEVEL);
    expect(linkedinLevel(-5, -5)).toBe(50);
    expect(linkedinLevel(Number.NaN, Number.NaN)).toBe(50);
    expect(linkedinLevel(Infinity, Infinity)).toBe(50);
    for (let years = 0; years <= 50; years += 0.7) {
      for (const endorsements of [0, 1, 2, 5, 10, 50, 500, 100_000]) {
        const level = linkedinLevel(years, endorsements);
        expect(level).toBeGreaterThanOrEqual(50);
        expect(level).toBeLessThanOrEqual(80);
      }
    }
  });
});

describe("factsToEvidence", () => {
  it("gives a listed skill the base level when nothing else backs it", () => {
    const ev = factsToEvidence(facts({ skills: [{ name: "Figma", endorsements: 0 }] }), NOW);
    expect(ev).toEqual([{ skill: "figma", level: 50, source: "linkedin", refId: null }]);
  });

  it("raises a skill by years of experience whose title or description mentions it", () => {
    const f = facts({
      skills: [{ name: "React", endorsements: 0 }, { name: "Python", endorsements: 0 }],
      experience: [job("Frontend Developer", "2021-01", "2024-12", "Built interfaces with React.")], // 4 years
    });
    expect(levelOf(f, "react")).toBe(70);
    expect(levelOf(f, "python")).toBe(50); // listed, but no job mentions it
  });

  it("combines years and endorsements and still stops at 80", () => {
    const f = facts({
      skills: [{ name: "React", endorsements: 31 }],
      experience: [job("React developer", "2010-01", null)], // 16 years, still there
    });
    expect(levelOf(f, "react")).toBe(80);
    for (const e of factsToEvidence(f, NOW)) expect(e.level).toBeLessThanOrEqual(80);
  });

  it("counts overlapping jobs once", () => {
    const f = facts({
      skills: [{ name: "React", endorsements: 0 }],
      experience: [job("React developer", "2020-01", "2021-12"), job("React freelancer", "2020-01", "2021-12")],
    });
    expect(yearsMentioning(f, ["react"], NOW)).toBeCloseTo(2, 5);
    expect(levelOf(f, "react")).toBe(60); // 2 years, not 4
  });

  it("counts adjacent jobs together and does not count a gap", () => {
    const adjacent = facts({ experience: [job("React dev", "2020-01", "2020-12"), job("React dev", "2021-01", "2021-12")] });
    expect(yearsMentioning(adjacent, ["react"], NOW)).toBeCloseTo(2, 5);
    const gap = facts({ experience: [job("React dev", "2015-01", "2015-12"), job("React dev", "2021-01", "2021-12")] });
    expect(yearsMentioning(gap, ["react"], NOW)).toBeCloseTo(2, 5);
  });

  it("treats a missing end date as 'still there' up to today, and ignores jobs with no start, backwards dates or a start in the future", () => {
    expect(yearsMentioning(facts({ experience: [job("React dev", "2024-06", null)] }), ["react"], NOW)).toBeCloseTo(25 / 12, 5); // Jun 2024 .. Jun 2026
    expect(yearsMentioning(facts({ experience: [job("React dev", null, "2020-01")] }), ["react"], NOW)).toBe(0);
    expect(yearsMentioning(facts({ experience: [job("React dev", "2022-01", "2020-01")] }), ["react"], NOW)).toBe(0);
    expect(yearsMentioning(facts({ experience: [job("React dev", "2030-01", null)] }), ["react"], NOW)).toBe(0);
    expect(yearsMentioning(facts({ experience: [job("React dev", "2020", "2022")] }), ["react"], NOW)).toBeCloseTo(3, 5); // a bare end year is the end of that year
  });

  it("matches whole words only: 'go' is not 'Google', and 'java' is not 'JavaScript'", () => {
    const f = facts({
      skills: [{ name: "Go", endorsements: 0 }, { name: "Java", endorsements: 0 }],
      experience: [job("Engineer at Google", "2015-01", "2024-12", "Wrote JavaScript.")],
    });
    expect(levelOf(f, "go")).toBe(50);
    expect(levelOf(f, "java")).toBe(50);
  });

  it("handles skills with regex characters and non-Latin skills", () => {
    const f = facts({
      skills: [{ name: "C++", endorsements: 0 }, { name: "Node.js", endorsements: 0 }, { name: "(((", endorsements: 0 }, { name: "Работа в екип", endorsements: 0 }],
      experience: [job("C++ developer", "2020-01", "2021-12", "Node.js services. Работа в екип всеки ден."), job("Dev", "2022-01", "2022-12")],
    });
    expect(() => factsToEvidence(f, NOW)).not.toThrow();
    expect(levelOf(f, "c++")).toBe(60);
    expect(levelOf(f, "node.js")).toBe(60);
    expect(levelOf(f, "екипна работа")).toBe(60); // matched through its folded name "работа в екип" too
  });

  it("merges spellings of one skill into one entry with the highest level", () => {
    const f = facts({ skills: [{ name: "React", endorsements: 1 }, { name: "ReactJS", endorsements: 31 }, { name: "react", endorsements: 0 }] });
    const ev = factsToEvidence(f, NOW);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ skill: "react", source: "linkedin", level: 60 });
  });

  it("drops empty and over-long skill names and caps the list", () => {
    const f = facts({ skills: [{ name: "  ", endorsements: 0 }, { name: "x".repeat(61), endorsements: 0 }, ...Array.from({ length: 100 }, (_, i) => ({ name: `Skill ${i}`, endorsements: i }))] });
    const ev = factsToEvidence(f, NOW);
    expect(ev.length).toBeLessThanOrEqual(60);
    expect(ev.every((e) => e.skill.length > 0 && e.skill.length <= 60)).toBe(true);
    expect(ev[0].level).toBeGreaterThanOrEqual(ev[ev.length - 1].level); // best first
  });

  it("gives nothing for a profile without skills", () => {
    expect(factsToEvidence(emptyProfileFacts(), NOW)).toEqual([]);
  });

  it("feeds the shared skillLevels(): LinkedIn evidence is a floor that lessons and interviews can beat", () => {
    const linkedin = factsToEvidence(facts({ skills: [{ name: "React", endorsements: 0 }] }), NOW);
    const levels = skillLevels([...linkedin, { skill: normalizeSkill("react"), level: EVIDENCE_LEVEL.interview, source: "interview", refId: null }]);
    expect(levels.get(normalizeSkill("react"))).toBe(85);
  });

  it("works on the parsed fixture, with every level inside 50-80", () => {
    const parsed = factsFromActorItems(JSON.parse(readFileSync(new URL("./fixtures/v3/linkedin-profile.json", import.meta.url), "utf8")));
    const ev = factsToEvidence(parsed, NOW);
    expect(ev.map((e) => e.skill)).toEqual(expect.arrayContaining(["react", "typescript", "css", "teamwork", "jest"]));
    for (const e of ev) {
      expect(e.source).toBe("linkedin");
      expect(e.level).toBeGreaterThanOrEqual(50);
      expect(e.level).toBeLessThanOrEqual(80);
    }
    // React: 12 endorsements (+7) and about 2.5 + 2.8 years of React jobs (+20 at most)
    expect(levelOf(parsed, "react")).toBeGreaterThan(levelOf(parsed, "teamwork") ?? 0);
  });
});
