import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { rankListings, withCvSkills, type ListingRow } from "@/lib/career/listing-match";
import { normalizeSkill } from "@/lib/contracts/skills";

const row = (id: string, title: string, skills: string[] | null): ListingRow => ({ id, title, company: "Acme", city: null, kind: "internship", skills });

describe("ranking the jobs of the app", () => {
  it("gives the share of the job's skills the person has, and sorts the best fit first", () => {
    const levels = new Map([[normalizeSkill("React"), 100]]);
    const ranked = rankListings([row("a", "Frontend", ["React", "Python"]), row("b", "Designer", ["Figma"])], levels);
    expect(ranked.map((r) => r.id)).toEqual(["a", "b"]);
    expect(ranked[0].percent).toBe(50);
    expect(ranked[0].strengths).toEqual(["React"]);
    expect(ranked[0].gaps).toEqual(["Python"]);
    expect(ranked[1].percent).toBe(0);
  });

  it("skips jobs without skills", () => {
    expect(rankListings([row("a", "No skills", null), row("b", "Empty", [])], new Map())).toEqual([]);
  });

  it("counts the CV's skills as declared, but never lowers a level the person already has", () => {
    const react = normalizeSkill("React");
    const levels = withCvSkills(new Map([[react, 90]]), ["React", "Figma"]);
    expect(levels.get(react)).toBe(90);
    expect(levels.get(normalizeSkill("Figma"))).toBe(30);
  });
});
