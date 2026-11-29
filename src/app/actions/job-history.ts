"use server";

import { revalidatePath } from "next/cache";
import { markViewed, setStar, type JobKind, type JobRef } from "@/lib/jobs/history";
import { requireUser } from "@/lib/session";

const KINDS: readonly JobKind[] = ["listing", "external", "pasted"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only a real job of one of the three kinds, with a short title and company. Anything else is ignored. */
function readJob(value: { kind?: unknown; id?: unknown; title?: unknown; company?: unknown }): JobRef | null {
  if (typeof value.kind !== "string" || !KINDS.includes(value.kind as JobKind)) return null;
  if (typeof value.id !== "string" || !UUID.test(value.id)) return null;
  return {
    kind: value.kind as JobKind,
    id: value.id,
    title: typeof value.title === "string" ? value.title.trim().slice(0, 200) : "",
    company: typeof value.company === "string" ? value.company.trim().slice(0, 120) : "",
  };
}

/** Called once when a job page opens (the page's own viewer, not the employer). */
export async function recordJobView(input: { kind: string; id: string; title: string; company: string }): Promise<void> {
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "employer") return;
  const job = readJob(input);
  if (!job) return;
  await markViewed(supabase, user.id, job);
  revalidatePath("/dashboard");
}

/** The star on a job: a form with the job and the new state ("1" to star, "0" to unstar). */
export async function toggleJobStar(formData: FormData): Promise<void> {
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "employer") return;
  const job = readJob({ kind: formData.get("kind"), id: formData.get("id"), title: formData.get("title"), company: formData.get("company") });
  if (!job) return;
  await setStar(supabase, user.id, job, formData.get("starred") === "1");
  revalidatePath("/dashboard");
}
