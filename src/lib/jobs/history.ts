import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingTable } from "@/lib/listings";
import type { WhatToLearnReport } from "@/lib/learn/what-to-learn";

/**
 * The jobs a person opened or starred (table job_history, migration 80), with the "what to learn" report once it is made.
 * When the table does not exist yet, the history is simply empty: nothing here may break a page.
 */

export type JobKind = "listing" | "external" | "pasted";
export type JobRef = { kind: JobKind; id: string; title: string; company: string };

function logIfUnexpected(error: { code?: string; message?: string } | null, where: string) {
  if (error && !isMissingTable(error)) console.error(`[job history] ${where}:`, error.code ?? "error");
}

/** Whether this job is starred, and its saved report. */
export async function jobFlags(supabase: SupabaseClient, userId: string, job: Pick<JobRef, "kind" | "id">): Promise<{ starred: boolean; report: WhatToLearnReport | null }> {
  const { data, error } = await supabase
    .from("job_history")
    .select("starred, report")
    .eq("user_id", userId)
    .eq("kind", job.kind)
    .eq("job_id", job.id)
    .maybeSingle<{ starred: boolean; report: WhatToLearnReport | null }>();
  logIfUnexpected(error, "flags");
  return { starred: data?.starred ?? false, report: data?.report ?? null };
}

/** Records that the person opened this job. Starring and the report are left as they are. */
export async function markViewed(supabase: SupabaseClient, userId: string, job: JobRef): Promise<void> {
  const { error } = await supabase.from("job_history").upsert(
    { user_id: userId, kind: job.kind, job_id: job.id, title: job.title.slice(0, 200), company: job.company.slice(0, 120), viewed_at: new Date().toISOString() },
    { onConflict: "user_id,kind,job_id" },
  );
  logIfUnexpected(error, "view");
}

export async function setStar(supabase: SupabaseClient, userId: string, job: JobRef, starred: boolean): Promise<void> {
  const { error } = await supabase.from("job_history").upsert(
    { user_id: userId, kind: job.kind, job_id: job.id, title: job.title.slice(0, 200), company: job.company.slice(0, 120), starred, viewed_at: new Date().toISOString() },
    { onConflict: "user_id,kind,job_id" },
  );
  logIfUnexpected(error, "star");
}

export async function saveReport(supabase: SupabaseClient, userId: string, job: JobRef, report: WhatToLearnReport): Promise<void> {
  const { error } = await supabase.from("job_history").upsert(
    { user_id: userId, kind: job.kind, job_id: job.id, title: job.title.slice(0, 200), company: job.company.slice(0, 120), report, report_at: new Date().toISOString() },
    { onConflict: "user_id,kind,job_id" },
  );
  logIfUnexpected(error, "report");
}

/**
 * The job whose "what to learn" report matters most for the home page: starred first, then the newest view, only jobs that
 * have a report. Gives its title and the first skill to learn (the first-priority one), or null.
 */
export async function latestReportedJob(supabase: SupabaseClient, userId: string): Promise<{ title: string; skill: string } | null> {
  const { data, error } = await supabase
    .from("job_history")
    .select("title, report")
    .eq("user_id", userId)
    .not("report", "is", null)
    .order("starred", { ascending: false })
    .order("viewed_at", { ascending: false })
    .limit(5)
    .returns<{ title: string; report: WhatToLearnReport | null }[]>();
  logIfUnexpected(error, "latest report");
  for (const row of data ?? []) {
    const first = row.report?.learn.find((item) => item.priority === "first") ?? row.report?.learn[0];
    if (row.title && first) return { title: row.title, skill: first.skill };
  }
  return null;
}
