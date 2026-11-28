"use server";

import { redirect } from "next/navigation";
import { educateMeForJob } from "@/lib/career/educate";
import { v3Disabled } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { str } from "@/lib/form";
import { recordEducateInterest } from "@/lib/jobs/interests";
import { ensureJobProfileId } from "@/lib/jobs/job-page";
import { startLinkImport } from "@/lib/jobs/link-import";
import { MAX_PASTED_TEXT, createPastedJob } from "@/lib/jobs/pasted";
import { pageDeps, runDeps } from "@/lib/jobs/server";
import type { EducateState, LinkImportState, TextImportState } from "@/lib/jobs/types";
import { MAX_LINK_LENGTH, isUuid } from "@/lib/jobs/urls";
import { requireOnboarded } from "@/lib/session";

/**
 * Server actions of the job pages (PARALLEL_PLAN.md DEN-6). New actions only: nothing here changes an existing one.
 * Every action answers `{ error: c.common.notReady }`-style when FEATURE_V3 is off, signs the user in itself
 * and only works with the signed-in user's own rows.
 */

/** "Read the post": a pasted link. A link that is already known goes straight to its job page; otherwise one actor run starts and the page polls it. */
export async function importJobLink(_prev: LinkImportState, formData: FormData): Promise<LinkImportState> {
  const { c, t } = await getCareerT();
  if (v3Disabled()) return { status: "error", message: c.common.notReady };
  const { user, supabase } = await requireOnboarded();

  const result = await startLinkImport(runDeps(supabase, user.id, t), { userId: user.id, rawLink: str(formData, "link", MAX_LINK_LENGTH + 600) });
  if (result.ok && result.kind === "ready") redirect(`/jobs/${result.jobId}`);
  if (result.ok) return { status: "polling", runId: result.runId };

  switch (result.reason) {
    case "empty":
      return { status: "error", message: c.jobs.errLinkEmpty };
    case "paste":
      return { status: "paste", message: c.jobs.pasteInstead };
    case "not-configured":
      return { status: "error", message: c.jobs.errNotConfigured };
    case "limit":
      return { status: "error", message: c.jobs.errLimit };
    case "busy":
      return { status: "error", message: c.jobs.errBusy };
    case "not-ready":
      return { status: "error", message: c.common.notReady };
    default:
      return { status: "error", message: c.common.errGeneric };
  }
}

/** "Show my match": a job built from pasted text, with no scraping. Success redirects to its page. */
export async function importJobText(_prev: TextImportState, formData: FormData): Promise<TextImportState> {
  const { c, t, lang } = await getCareerT();
  if (v3Disabled()) return { status: "error", message: c.common.notReady };
  const { supabase, user } = await requireOnboarded();

  const result = await createPastedJob(pageDeps(supabase, user.id, t, lang), { text: str(formData, "text", MAX_PASTED_TEXT) });
  if (result.ok) redirect(`/jobs/pasted/${result.profileId}`);
  switch (result.reason) {
    case "too-short":
      return { status: "error", message: c.jobs.errPasteShort };
    case "quota":
    case "moderated":
      return { status: "error", message: result.message ?? c.common.errGeneric };
    case "not-ready":
      return { status: "error", message: c.common.notReady };
    default:
      return { status: "error", message: c.common.errGeneric };
  }
}

/**
 * "Educate me for this job". `kind` says what `id` is: an ad from another site ("external": the user may only use ads
 * from their own runs) or a job built from pasted text ("profile"). The click is recorded in `job_interests`
 * (tolerant), then Aleksandar's `educateMeForJob` is called through the adapter in `src/lib/career/educate.ts`.
 */
export async function educateForJob(_prev: EducateState, formData: FormData): Promise<EducateState> {
  const { c, t, lang } = await getCareerT();
  if (v3Disabled()) return { status: "error", message: c.common.notReady };
  const { supabase, user } = await requireOnboarded();

  const kind = formData.get("kind");
  const id = formData.get("id");
  if (!isUuid(id) || (kind !== "external" && kind !== "profile")) return { status: "error", message: c.common.errGeneric };

  const deps = pageDeps(supabase, user.id, t, lang);
  let profileId: string | null;
  if (kind === "external") {
    const ensured = await ensureJobProfileId(deps, { userId: user.id, jobId: id });
    if (!ensured.ok) return { status: "error", message: ensured.reason === "not-ready" ? c.common.notReady : c.common.errGeneric };
    profileId = ensured.profileId;
  } else {
    const profile = await deps.loadJobProfile(id).catch(() => null);
    // Only pasted jobs can use a profile id directly. External ads require the run ownership check above.
    profileId = profile?.source === "role" && profile.url?.startsWith("/pasted-job/") ? profile.id : null;
  }
  if (!profileId) return { status: "error", message: c.jobs.educateNoProfile };

  const replace = formData.get("replace") === "1";
  // The initial click records interest. Confirming the same request would refresh its timestamp.
  if (!replace) await recordEducateInterest(user.id, profileId);
  const result = await educateMeForJob(profileId, replace ? { replace: true } : undefined);
  if (result.ok) return { status: "ok", added: result.addedSteps };
  return { status: result.confirmReplace ? "confirm-replace" : "error", message: result.error };
}
