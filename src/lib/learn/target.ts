import { z } from "zod";
import { normalizeSkill, skillLevels, type EvidenceSource, type SkillEvidence } from "@/lib/contracts";
import { JOB_LEVELS, type JobLevel, type PathTarget, type Requirement, type SkillLevels } from "./types";

/**
 * Reading what the path generator needs from the database: the target job (a job_profiles row) and the
 * user's skill levels (skill_evidence rows). Rows are untrusted input, so they are parsed, not cast.
 */

const MAX_REQUIREMENTS = 12;

const RawRequirement = z.object({
  skill: z.string(),
  label: z.string().optional(),
  weight: z.number().optional(),
  minLevel: z.number().optional(),
});

/** A job_profiles row (columns of the v3_core migration). */
export type JobProfileRow = { title: string; job_level: string; requirements: unknown };

/** The target for a job profile: requirements normalized and clamped; malformed entries are skipped. Null if unusable. */
export function targetFromJobRow(row: JobProfileRow | null | undefined): PathTarget | null {
  if (!row || typeof row.title !== "string" || row.title.trim().length < 2) return null;
  const level: JobLevel = (JOB_LEVELS as readonly string[]).includes(row.job_level) ? (row.job_level as JobLevel) : "junior";
  const list = Array.isArray(row.requirements) ? row.requirements : [];
  const seen = new Set<string>();
  const requirements: Requirement[] = [];
  for (const item of list) {
    const r = RawRequirement.safeParse(item);
    if (!r.success) continue;
    const skill = normalizeSkill(r.data.skill);
    if (!skill || seen.has(skill)) continue;
    seen.add(skill);
    const weight = Math.round(r.data.weight ?? 2);
    requirements.push({
      skill,
      label: (r.data.label ?? r.data.skill).trim().slice(0, 60) || skill,
      weight: (weight <= 1 ? 1 : weight >= 3 ? 3 : 2) as 1 | 2 | 3,
      minLevel: Math.max(0, Math.min(100, Math.round(r.data.minLevel ?? 50))),
    });
    if (requirements.length === MAX_REQUIREMENTS) break;
  }
  return { title: row.title.trim().slice(0, 120), level, requirements };
}

const SOURCES = new Set<EvidenceSource>(["linkedin", "achievement", "lesson", "exercise", "review", "interview", "certificate"]);

/** A skill_evidence row (columns of the v3_core migration). */
export type EvidenceRow = { skill: string; skill_level: number | string; evidence_source: string; ref_id: string | null };

/** The user's level per skill from their evidence rows: highest level per normalized skill, bad rows skipped. */
export function levelsFromEvidence(rows: readonly EvidenceRow[] | null | undefined): SkillLevels {
  const evidence: SkillEvidence[] = [];
  for (const row of rows ?? []) {
    const level = Number(row.skill_level);
    const skill = normalizeSkill(String(row.skill ?? ""));
    if (!skill || !Number.isFinite(level) || !SOURCES.has(row.evidence_source as EvidenceSource)) continue;
    evidence.push({ skill, level: Math.max(0, Math.min(100, level)), source: row.evidence_source as EvidenceSource, refId: row.ref_id });
  }
  return skillLevels(evidence);
}
