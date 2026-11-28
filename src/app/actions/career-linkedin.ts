"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import type { ActionState } from "@/lib/form";
import { v3Disabled } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { createImportDeps } from "@/lib/linkedin/deps";
import { runPdfImport, runUrlImport, type ImportOptions, type ImportResult } from "@/lib/linkedin/import-flow";
import { failureMessage, successMessage } from "@/lib/linkedin/messages";
import { PDF_HEAD_BYTES, PDF_MAX_BYTES, pdfProblem } from "@/lib/linkedin/pdf";
import type { Profile } from "@/lib/types";

/**
 * DEN-1 LinkedIn import. Two actions with the stable ActionState shape ({ error } or { ok, message }); both sit behind
 * FEATURE_V3, need a signed-in non-employer, and need the ticked "this is my own public profile" box. Every id here
 * comes from the session, never from the form. The rules themselves (24 h limit, 3 paid attempts a day, table check
 * before Apify, own-profile name check, only empty fields filled, moderation) live in src/lib/linkedin/import-flow.ts,
 * which has the tests.
 *
 * The URL import waits for Apify for up to two minutes. A server action is limited by the `maxDuration` of the PAGE
 * that uses it, so every page that shows the import card must export `maxDuration` (src/app/onboarding/page.tsx does;
 * src/app/career/page.tsx needs it too).
 */

/** The account name and the "my LinkedIn name is different" box: what the own-profile check needs (both from the session or the form). */
function importOptions(profile: Pick<Profile, "full_name" | "first_name" | "middle_name" | "last_name">, formData: FormData): ImportOptions {
  return {
    account: { first: profile.first_name, middle: profile.middle_name, last: profile.last_name, full: profile.full_name },
    confirmName: formData.get("confirm_name") === "on",
  };
}

function finish(result: ImportResult, c: Awaited<ReturnType<typeof getCareerT>>["c"]): ActionState {
  if (!result.ok) return { error: failureMessage(c.linkedin, result, c.common) };
  revalidatePath("/", "layout"); // the page shows the new profile fields and the import summary
  return { ok: true, message: successMessage(c.linkedin, result) };
}

/** Imports the signed-in user's own public LinkedIn profile from the link they pasted. */
export async function importLinkedIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { c, t } = await getCareerT();
  if (v3Disabled()) return { error: c.common.notReady };
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "employer") return { error: c.common.notReady };
  if (formData.get("consent") !== "on") return { error: c.linkedin.errConsent };

  const link = formData.get("linkedin_url");
  const result = await runUrlImport(createImportDeps(supabase, t), user.id, typeof link === "string" ? link : "", importOptions(profile, formData));
  return finish(result, c);
}

/** The fallback: the user's own LinkedIn "Save to PDF" file (2 MB at most), read by Gemini into the same facts. */
export async function importLinkedInPdf(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { c, t } = await getCareerT();
  if (v3Disabled()) return { error: c.common.notReady };
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "employer") return { error: c.common.notReady };
  if (formData.get("consent") !== "on") return { error: c.linkedin.errConsent };

  const file = formData.get("pdf");
  if (!(file instanceof File)) return { error: c.linkedin.errNoFile };
  // what the file IS, from its first bytes: the name and the type the browser reports can be faked
  const problem = pdfProblem(file.size, new Uint8Array(await file.slice(0, PDF_HEAD_BYTES).arrayBuffer()));
  if (problem === "empty") return { error: c.linkedin.errNoFile };
  if (problem === "size") return { error: c.linkedin.errPdfSize };
  if (problem === "type") return { error: c.linkedin.errPdfType };

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > PDF_MAX_BYTES) return { error: c.linkedin.errPdfSize };
  return finish(await runPdfImport(createImportDeps(supabase, t), user.id, bytes, importOptions(profile, formData)), c);
}
