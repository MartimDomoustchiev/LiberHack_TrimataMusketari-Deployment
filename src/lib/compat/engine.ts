import type { Compat, JobProfile, SkillGap, SkillKey } from "@/lib/compat/contracts-shim";

/**
 * The compatibility between what a person can do and what a job asks for.
 *
 *   percent = sum(weight * min(have / need, 1)) / sum(weight)
 *
 * No AI and no database, so it is the same everywhere and rises the moment new evidence is recorded.
 * - `have` is the person's level for the skill (0 when there is no evidence), `need` is the requirement's
 *   minLevel (at least 1, so a bad requirement can't divide by zero).
 * - `strengths` are the requirements the person already meets (have >= need), most important first.
 *   A skill with no evidence never appears here.
 * - `gaps` are the requirements not met yet, biggest weighted shortfall first.
 * A job with no requirements has no meaningful percentage: it returns 0, and callers show no bar
 * (see `hasRequirements`).
 */
export function compatibility(levels: Map<SkillKey, number>, job: Pick<JobProfile, "requirements">): Compat {
  let weightSum = 0;
  let score = 0;
  const strengths: Compat["strengths"] = [];
  const gaps: SkillGap[] = [];
  const seen = new Set<string>();

  for (const req of job.requirements) {
    if (!req.skill || seen.has(req.skill)) continue; // a skill counts once
    seen.add(req.skill);
    const weight = req.weight;
    const need = Math.max(1, Math.min(100, Math.round(req.minLevel)));
    const have = Math.max(0, Math.min(100, levels.get(req.skill) ?? 0));
    weightSum += weight;
    score += weight * Math.min(have / need, 1);
    if (have >= need && have > 0) strengths.push({ skill: req.skill, label: req.label, level: have });
    else gaps.push({ skill: req.skill, label: req.label, have, need, weight });
  }

  strengths.sort((a, b) => weightOf(job, b.skill) - weightOf(job, a.skill) || b.level - a.level);
  gaps.sort((a, b) => b.weight * (b.need - b.have) - a.weight * (a.need - a.have));

  return { percent: weightSum === 0 ? 0 : Math.round((score / weightSum) * 100), strengths, gaps };
}

function weightOf(job: Pick<JobProfile, "requirements">, skill: SkillKey): number {
  return job.requirements.find((r) => r.skill === skill)?.weight ?? 0;
}

/** Whether there is anything to compare against: without requirements, show no bar instead of 0%. */
export function hasRequirements(job: Pick<JobProfile, "requirements">): boolean {
  return job.requirements.some((r) => Boolean(r.skill));
}
