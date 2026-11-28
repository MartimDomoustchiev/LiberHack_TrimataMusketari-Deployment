import {
  EVIDENCE_LEVEL,
  clampEvidenceLevel,
  skillLevels,
  type EvidenceSource,
  type SkillEvidence,
  type SkillKey,
} from "@/lib/contracts";
import { toSkillKey } from "@/lib/compat/skill-key";

/**
 * Pure part of "what can this person do?": turns evidence rows and the skills already on the profile into one
 * table of levels (0-100 per skill). No database and no Next.js here, so it is unit-tested directly;
 * `levels.ts` does the reading.
 */

/**
 * Level of a skill the person only DECLARED (typed it in their profile, nothing proves it yet).
 * Deliberately below a lesson read (EVIDENCE_LEVEL.lesson = 35): a claim alone counts for a little, so the %
 * is not zero from day one, and it rises as soon as there is proof.
 * It meets only a requirement asked at 30 or lower, and earns part of the credit for a higher one (30 of 50 is 60%).
 * The built-in roles ask at least 35 for everything (see FALLBACK_ROLES), and the cards say where a strength came from
 * ("You added it to your profile"), so a declared skill is always labelled as such.
 */
export const DECLARED_SKILL_LEVEL = 30;

/** Where the highest level of a skill came from; "declared" is a typed-in skill without proof. */
export type SkillOrigin = EvidenceSource | "declared";

export type SkillProfile = {
  levels: Map<SkillKey, number>;
  /** the origin of the evidence that gave the highest level */
  origins: Map<SkillKey, SkillOrigin>;
};

const KNOWN_SOURCES: ReadonlySet<string> = new Set(Object.keys(EVIDENCE_LEVEL));
const MAX_SKILL_CHARS = 60;

/** A skill name from user-written or database text: a non-empty, reasonably short string, normalized. */
function toSkill(raw: unknown): SkillKey | null {
  return toSkillKey(raw, MAX_SKILL_CHARS);
}

/** Rows of `skill_evidence` (own rows) -> evidence. Rows with a bad skill, level or source are dropped. */
export function evidenceFromRows(rows: unknown): SkillEvidence[] {
  if (!Array.isArray(rows)) return [];
  const out: SkillEvidence[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const skill = toSkill(r.skill);
    if (typeof r.skill_level !== "number" && typeof r.skill_level !== "string") continue;
    const level = Number(r.skill_level);
    if (!skill || !Number.isFinite(level)) continue;
    if (typeof r.evidence_source !== "string" || !KNOWN_SOURCES.has(r.evidence_source)) continue;
    out.push({
      skill,
      level,
      source: r.evidence_source as EvidenceSource,
      refId: typeof r.ref_id === "string" ? r.ref_id : null,
    });
  }
  return out;
}

/**
 * Evidence rows + the skills on the profile -> levels and origins. The highest level per skill wins:
 * - `evidence`: rows from skill_evidence (LinkedIn, lessons, exercises, reviews, interviews, certificates);
 * - `achievementSkills`: skills of the achievements the person logged -> EVIDENCE_LEVEL.achievement;
 * - `declaredSkills`: skills typed into the profile -> DECLARED_SKILL_LEVEL.
 * The last two are the fallback that makes the % meaningful before the skill_evidence table exists.
 */
export function buildSkillProfile(input: { evidence: SkillEvidence[]; achievementSkills: string[]; declaredSkills: string[] }): SkillProfile {
  const tagged: { item: SkillEvidence; origin: SkillOrigin }[] = input.evidence
    .map((item) => ({
      item: { ...item, level: clampEvidenceLevel(Math.round(item.level)) },
      origin: item.source,
    }))
    .filter(({ item }) => item.skill && item.level > 0);
  for (const raw of input.achievementSkills) {
    const skill = toSkill(raw);
    if (skill) tagged.push({ item: { skill, level: EVIDENCE_LEVEL.achievement, source: "achievement", refId: null }, origin: "achievement" });
  }
  for (const raw of input.declaredSkills) {
    const skill = toSkill(raw);
    // skillLevels only reads `skill` and `level`; the source field is a placeholder for the declared skills
    if (skill) tagged.push({ item: { skill, level: DECLARED_SKILL_LEVEL, source: "achievement", refId: null }, origin: "declared" });
  }

  const levels = skillLevels(tagged.map((t) => t.item));
  const origins = new Map<SkillKey, SkillOrigin>();
  for (const { item, origin } of tagged) {
    const best = levels.get(item.skill);
    if (best === undefined || origins.has(item.skill)) continue;
    if (item.level === best) origins.set(item.skill, origin);
  }
  return { levels, origins };
}
