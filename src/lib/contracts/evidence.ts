import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { clampEvidenceLevel, normalizeSkill, type SkillEvidence } from "./skills";

/** Record evidence for a verified user. The caller must authorize and validate the evidence. */
export async function recordSkillEvidence(userId: string, items: readonly SkillEvidence[]): Promise<void> {
  const rows = items.map((item) => ({
    user_id: userId,
    skill: normalizeSkill(item.skill),
    skill_level: clampEvidenceLevel(item.level),
    evidence_source: item.source,
    ref_id: item.refId,
  })).filter((item) => item.skill.length > 0);
  if (!rows.length) return;

  const { error } = await createAdminClient().from("skill_evidence").insert(rows);
  if (!error || error.code === "PGRST205" || error.code === "42P01") return;
  throw new Error("Could not record skill evidence", { cause: error });
}
