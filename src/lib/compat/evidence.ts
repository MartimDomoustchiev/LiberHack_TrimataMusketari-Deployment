import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isNotReady } from "@/lib/career/db";
import { clampEvidenceLevel, normalizeSkill, type EvidenceSource, type SkillEvidence } from "@/lib/contracts";

export type EvidenceResult = { ok: true } | { ok: false; notReady: boolean };

const rows = (userId: string, items: SkillEvidence[]) =>
  items
    .filter((i) => i.skill && i.level > 0)
    .map((item) => ({
      user_id: userId,
      skill: normalizeSkill(item.skill),
      skill_level: Math.max(1, clampEvidenceLevel(Math.round(item.level))),
      evidence_source: item.source,
      ref_id: item.refId,
    }))
    .filter((row) => row.skill);

/**
 * Adds skill evidence for a user (the compatibility % is computed from this table). Written with the service
 * role, because users can only read their own rows. Treats a missing table as "not ready yet".
 * The import and certificate flows need to distinguish a missing table from a successful write.
 */
export async function recordSkillEvidence(userId: string, items: SkillEvidence[]): Promise<EvidenceResult> {
  const data = rows(userId, items);
  if (data.length === 0) return { ok: true };
  const { error } = await createAdminClient().from("skill_evidence").insert(data);
  if (!error) return { ok: true };
  if (!isNotReady(error)) console.error("recordSkillEvidence failed:", error.code);
  return { ok: false, notReady: isNotReady(error) };
}

/**
 * Replaces all of one user's evidence of one source (a LinkedIn re-import must not pile up copies).
 * Deletes first, then inserts; if the insert fails the old rows are gone, so callers only use it for
 * sources they can rebuild.
 */
export async function replaceSkillEvidence(userId: string, source: EvidenceSource, items: SkillEvidence[]): Promise<EvidenceResult> {
  const admin = createAdminClient();
  const { error: delError } = await admin.from("skill_evidence")
    .delete().eq("user_id", userId).eq("evidence_source", source);
  if (delError) {
    if (!isNotReady(delError)) console.error("replaceSkillEvidence failed:", delError.code);
    return { ok: false, notReady: isNotReady(delError) };
  }
  return recordSkillEvidence(userId, items.filter((i) => i.source === source));
}
