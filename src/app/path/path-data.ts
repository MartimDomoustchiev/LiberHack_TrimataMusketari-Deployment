import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { compatibility, type JobProfile } from "@/lib/contracts";
import {
  buildPathView, type ChapterRow, type LessonRow, type ProgressRow, type StepRow,
} from "@/lib/learn/path-view";
import { isNotReady } from "@/lib/learn/save";
import { loadGameAttempts } from "@/lib/learn/game-data";
import { levelsFromEvidence, targetFromJobRow, type EvidenceRow, type JobProfileRow } from "@/lib/learn/target";

type ReadResult<T> = { data: T | null; error: PostgrestError | null };

function readData<T>({ data, error }: ReadResult<T>): T | null {
  if (!error) return data;
  if (isNotReady(error.code) || error.code === "42703") return null;
  throw new Error("Could not load learning path", { cause: error });
}

// Replays and skill evidence can reach the PostgREST response limit even on a short path.
async function readRows<T>(query: { range(from: number, to: number): PromiseLike<ReadResult<T[]>> }): Promise<T[] | null> {
  const pageSize = 500;
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = readData(await query.range(offset, offset + pageSize - 1));
    if (!page) return null;
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

/** Read the signed-in user's chapter path. Before the v3 migration, a legacy path has no chapter rows. */
export async function loadPathView(supabase: SupabaseClient, userId: string, pathId: string) {
  return (await loadPathGameView(supabase, userId, pathId))?.view ?? null;
}

export async function loadPathGameView(supabase: SupabaseClient, userId: string, pathId: string) {
  const chapters = await readRows(supabase.from("path_chapters")
    .select("id, sort_order, job_level, title, goal, test_out")
    .eq("user_id", userId).eq("path_id", pathId).order("id").returns<ChapterRow[]>());
  if (!chapters?.length) return null;

  // Each user has one path. The view matches owned rows by step, lesson and chapter id.
  const [steps, lessons, attempts, progress, interviews] = await Promise.all([
    readRows(supabase.from("path_steps").select("id, chapter_id, position, title, description, done")
      .eq("path_id", pathId).order("id").returns<StepRow[]>()),
    readRows(supabase.from("path_lessons").select("id, step_id, sort_order, title")
      .eq("user_id", userId).order("id").returns<LessonRow[]>()),
    loadGameAttempts(supabase, userId),
    readRows(supabase.from("lesson_progress").select("lesson_id, status")
      .eq("user_id", userId).order("lesson_id").returns<ProgressRow[]>()),
    readRows(supabase.from("chapter_interviews").select("chapter_id")
      .eq("user_id", userId).eq("passed", true).order("id").returns<{ chapter_id: string }[]>()),
  ]);

  const passedChapterIds = new Set(interviews?.map((row) => row.chapter_id));
  const view = buildPathView({
    chapters,
    steps: steps ?? [],
    lessons: lessons ?? [],
    attempts,
    progress: progress ?? [],
    passedChapterIds,
  });
  return view ? { view, attempts, passedChapterIds } : null;
}

type TargetJobRow = JobProfileRow & Pick<JobProfile, "id" | "company" | "city" | "url"> & { job_source: JobProfile["source"] };

export async function loadPathCompatibility(supabase: SupabaseClient, userId: string, pathId: string) {
  const path = readData(await supabase.from("paths").select("target_job_id").eq("user_id", userId)
    .eq("id", pathId).maybeSingle<{ target_job_id: string | null }>());
  if (!path?.target_job_id) return null;

  const [jobResult, evidence] = await Promise.all([
    supabase.from("job_profiles").select("id, job_source, title, company, city, url, job_level, requirements")
      .eq("id", path.target_job_id).maybeSingle<TargetJobRow>(),
    readRows(supabase.from("skill_evidence").select("skill, skill_level, evidence_source, ref_id")
      .eq("user_id", userId).order("id").returns<EvidenceRow[]>()),
  ]);
  const row = readData(jobResult);
  const target = targetFromJobRow(row);
  if (!row || !target || !evidence) return null;

  const job: JobProfile = { ...target, id: row.id, source: row.job_source, company: row.company, city: row.city, url: row.url };
  return compatibility(levelsFromEvidence(evidence), job);
}
