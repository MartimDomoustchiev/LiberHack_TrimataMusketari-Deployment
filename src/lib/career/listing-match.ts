import { compatibility } from "@/lib/compat/engine";
import { DECLARED_SKILL_LEVEL } from "@/lib/compat/levels-core";
import type { Requirement } from "@/lib/contracts/jobs";
import { normalizeSkill, type SkillKey } from "@/lib/contracts/skills";

/**
 * Jobs of the app ranked by how well the person fits them. The levels are the person's skill levels (lessons, exercises,
 * achievements, LinkedIn) plus the skills of their CV, which count as declared. Each job is its skills as requirements.
 * Pure: unit-tested in tests/career-listing-match.test.ts.
 */
export type ListingRow = { id: string; title: string; company: string; city: string | null; kind: string; skills: string[] | null };
export type ListingMatch = {
  id: string; title: string; company: string; city: string | null; kind: string;
  percent: number; strengths: string[]; gaps: string[];
};

/** The levels plus the CV's skills: a skill named in the CV reaches the declared level unless the person has more. */
export function withCvSkills(levels: Map<SkillKey, number>, cvSkills: string[]): Map<SkillKey, number> {
  const out = new Map(levels);
  for (const raw of cvSkills) {
    const key = normalizeSkill(raw);
    out.set(key, Math.max(out.get(key) ?? 0, DECLARED_SKILL_LEVEL));
  }
  return out;
}

export function rankListings(listings: ListingRow[], levels: Map<SkillKey, number>, limit = 8): ListingMatch[] {
  const matches: ListingMatch[] = [];
  for (const listing of listings) {
    const requirements = new Map<SkillKey, Requirement>();
    for (const raw of listing.skills ?? []) {
      const label = raw.trim();
      if (!label) continue;
      const skill = normalizeSkill(label);
      if (!requirements.has(skill)) requirements.set(skill, { skill, label, weight: 2, minLevel: 50 });
    }
    if (requirements.size === 0) continue;
    const compat = compatibility(levels, { requirements: [...requirements.values()] });
    if (!Number.isFinite(compat.percent)) continue;
    matches.push({
      id: listing.id,
      title: listing.title,
      company: listing.company,
      city: listing.city,
      kind: listing.kind,
      percent: Math.round(compat.percent),
      strengths: compat.strengths.slice(0, 3).map((s) => s.label),
      gaps: compat.gaps.slice(0, 3).map((g) => g.label),
    });
  }
  return matches.sort((a, b) => b.percent - a.percent || a.title.localeCompare(b.title)).slice(0, limit);
}
