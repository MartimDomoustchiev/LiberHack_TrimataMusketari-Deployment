export type SkillKey = string & { readonly __brand: "SkillKey" };

const synonyms = new Map([
  ["reactjs", "react"],
  ["react-js", "react"],
  ["js", "javascript"],
  ["ts", "typescript"],
  ["uxui", "ux-ui"],
  ["uiux", "ux-ui"],
  ["ui-ux", "ux-ui"],
]);

/** Make a lowercase hyphenated key, resolve aliases, and keep + and # in names like C++ and C#. */
export function normalizeSkill(raw: string): SkillKey {
  const key = raw.normalize("NFKC").trim().toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}+#]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return (synonyms.get(key) ?? key) as SkillKey;
}

export type EvidenceSource =
  | "linkedin" | "achievement" | "lesson" | "exercise" | "review" | "interview" | "certificate";

export type SkillEvidence = {
  skill: SkillKey;
  level: number;
  source: EvidenceSource;
  refId: string | null;
};

/** Default evidence levels shared by every writer. */
export const EVIDENCE_LEVEL = {
  linkedin: 50, // Matching experience can raise this to 80.
  achievement: 55,
  lesson: 35,
  exercise: 60,
  review: 70,
  interview: 85,
  certificate: 80,
} as const satisfies Record<EvidenceSource, number>;

/** Bound a level to 0–100 before storing it, treating NaN as zero. */
export function clampEvidenceLevel(level: number): number {
  return Number.isNaN(level) ? 0 : Math.min(100, Math.max(0, level));
}

/** Keep the highest evidence level recorded for each canonical skill. */
export function skillLevels(evidence: readonly SkillEvidence[]): Map<SkillKey, number> {
  const levels = new Map<SkillKey, number>();
  for (const { skill, level } of evidence) {
    levels.set(skill, Math.max(levels.get(skill) ?? 0, level));
  }
  return levels;
}
