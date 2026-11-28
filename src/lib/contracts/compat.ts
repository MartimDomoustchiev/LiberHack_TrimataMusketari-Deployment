import type { JobProfile } from "./jobs";
import type { SkillKey } from "./skills";

export type SkillGap = { skill: SkillKey; label: string; have: number; need: number; weight: number };
export type Compat = {
  percent: number;
  strengths: { skill: SkillKey; label: string; level: number }[];
  gaps: SkillGap[];
};

/** Score the weighted mean of min(have / need, 1) as an unrounded percentage. */
export function compatibility(levels: ReadonlyMap<SkillKey, number>, job: JobProfile): Compat | null {
  if (job.requirements.length === 0) return null;

  const requirements = [...job.requirements].sort(
    (a, b) => b.weight - a.weight || a.label.localeCompare(b.label, "en"),
  );
  const strengths: Compat["strengths"] = [];
  const gaps: SkillGap[] = [];
  let score = 0;
  let totalWeight = 0;

  for (const { skill, label, minLevel: need, weight } of requirements) {
    const have = levels.get(skill) ?? 0;
    score += weight * (need === 0 ? 1 : Math.min(have / need, 1));
    totalWeight += weight;

    if (have < need) {
      gaps.push({ skill, label, have, need, weight });
    } else if (have > 0) {
      strengths.push({ skill, label, level: have });
    }
  }

  return { percent: (100 * score) / totalWeight, strengths, gaps };
}
