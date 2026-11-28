"use server";

import { revalidatePath } from "next/cache";
import { isNotReady } from "@/lib/career/db";
import { v3Disabled } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { findCertificate } from "@/lib/certificates/catalog";
import { certificateEvidence } from "@/lib/certificates/evidence";
import { CREDENTIAL_URL_MAX, parseCredentialUrl } from "@/lib/certificates/url";
import { recordSkillEvidence } from "@/lib/compat/evidence";
import { str, type ActionState } from "@/lib/form";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * "I have it": the user says they hold a catalog certificate and gives the link to their credential.
 * - Only a catalog id counts, and the skills come from the catalog entry, never from the form.
 * - The link is checked (https, at most 500 characters, no user name or password in it, a plausible public host) but NOT
 *   stored and not opened: `skill_evidence` has no column for it. So this is the user's own confirmation, not a verified
 *   credential, and the screen says so. A mistake can be undone with `unclaimCertificate`.
 * - Idempotent: if evidence for this certificate (`ref_id` = the catalog id) already exists, nothing is added.
 * - Writes go through the service role (users can only read their own evidence), always for the signed-in user.
 */
export async function claimCertificate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { c } = await getCareerT();
  if (v3Disabled()) return { error: c.common.notReady };
  const { user, profile } = await requireUser();
  if (profile.role === "employer") return { error: c.common.errGeneric };
  const C = c.certificates;

  const entry = findCertificate(str(formData, "certificate_id", 60));
  if (!entry) return { error: C.errUnknown };

  const link = parseCredentialUrl(str(formData, "credential_url", CREDENTIAL_URL_MAX + 100));
  if (!link.ok) {
    const message = { empty: C.errUrlRequired, too_long: C.errUrlLong, not_https: C.errUrlHttps, credentials: C.errUrlCredentials, invalid: C.errUrl }[link.reason];
    return { error: message };
  }

  // already added? Then do nothing, so pressing the button twice never stacks evidence
  const { data: existing, error: lookupError } = await createAdminClient()
    .from("skill_evidence")
    .select("skill")
    .eq("user_id", user.id)
    .eq("evidence_source", "certificate")
    .eq("ref_id", entry.id)
    .limit(1);
  if (lookupError) return { error: isNotReady(lookupError) ? c.common.notReady : c.common.errGeneric };
  if (existing && existing.length > 0) return { ok: true, message: C.alreadyAdded };

  const saved = await recordSkillEvidence(user.id, certificateEvidence(entry));
  if (!saved.ok) return { error: saved.notReady ? c.common.notReady : c.common.errGeneric };

  revalidatePath("/career");
  revalidatePath("/path");
  return { ok: true, message: C.added };
}

/**
 * The undo of "I have it": removes this user's own evidence for ONE catalog certificate (source "certificate", `ref_id` =
 * the catalog id), so a mis-click is not permanent. Evidence from other sources (LinkedIn, lessons, ...) is not touched.
 * - Only a catalog id counts; the user always comes from the session, never from the form.
 * - Deleting a row that is not there is fine (nothing to undo is not an error).
 * - Writes go through the service role (users can only read their own evidence).
 */
export async function unclaimCertificate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { c } = await getCareerT();
  if (v3Disabled()) return { error: c.common.notReady };
  const { user, profile } = await requireUser();
  if (profile.role === "employer") return { error: c.common.errGeneric };

  const entry = findCertificate(str(formData, "certificate_id", 60));
  if (!entry) return { error: c.certificates.errUnknown };

  const { error } = await createAdminClient()
    .from("skill_evidence")
    .delete()
    .eq("user_id", user.id)
    .eq("evidence_source", "certificate")
    .eq("ref_id", entry.id);
  if (error) return { error: isNotReady(error) ? c.common.notReady : c.common.errGeneric };

  revalidatePath("/career");
  revalidatePath("/path");
  return { ok: true, message: c.certificates.removed };
}
