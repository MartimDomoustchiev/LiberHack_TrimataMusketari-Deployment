import { EVIDENCE_LEVEL, normalizeSkill, type SkillEvidence } from "@/lib/compat/contracts-shim";
import type { Certificate } from "@/lib/certificates/schema";

/**
 * The skill evidence "I have it" adds for a certificate: every skill of the catalog entry at the certificate level
 * (EVIDENCE_LEVEL.certificate = 80), source "certificate", `refId` = the catalog id (which is also how pressing the
 * button twice is recognised). Skills only ever come from the catalog entry, never from the form.
 */
export function certificateEvidence(entry: Pick<Certificate, "id" | "skills">): SkillEvidence[] {
  const seen = new Set<string>();
  const out: SkillEvidence[] = [];
  for (const raw of entry.skills) {
    const skill = normalizeSkill(raw);
    if (!skill || seen.has(skill)) continue;
    seen.add(skill);
    out.push({ skill, level: EVIDENCE_LEVEL.certificate, source: "certificate", refId: entry.id });
  }
  return out;
}
