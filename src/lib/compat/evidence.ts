import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isNotReady } from "@/lib/career/db";
import type { EvidenceSource, SkillEvidence } from "@/lib/compat/contracts-shim";

export type EvidenceResult = { ok: true } | { ok: false; notReady: boolean };

const rows = (userId: string, items: SkillEvidence[]) =>
  items
    .filter((i) => i.skill && i.level > 0)
    .map((i) => ({ user_id: userId, skill: i.skill, level: Math.max(1, Math.min(100, Math.round(i.level))), source: i.source, ref_id: i.refId }));

/**
 * Adds skill evidence for a user (the compatibility % is computed from this table). Written with the service
 * role, because users can only read their own rows. Treats a missing table as "not ready yet".
 * Stand-in for `recordSkillEvidence` from Martin's contracts; same name and meaning.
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
  const { error: delError } = await admin.from("skill_evidence").delete().eq("user_id", userId).eq("source", source);
  if (delError) {
    if (!isNotReady(delError)) console.error("replaceSkillEvidence failed:", delError.code);
    return { ok: false, notReady: isNotReady(delError) };
  }
  return recordSkillEvidence(userId, items.filter((i) => i.source === source));
}
