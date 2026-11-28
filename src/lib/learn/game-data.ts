import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { calculateProgress, type GameAttempt, type QuizLessonKey } from "./game-progress";
import { isNotReady } from "./save";

type ReadResult<T> = { data: T | null; error: PostgrestError | null };
type GamePath = { id: string; dream: string };
type LeagueRow = { place: number; first_name: string; initials: string; xp: number; is_me: boolean };

function read<T>({ data, error }: ReadResult<T>): T | null {
  if (!error) return data;
  if (isNotReady(error.code) || error.code === "42703") return null;
  throw new Error("Could not load game progress", { cause: error });
}

/** Use stable ordering and read the full history across PostgREST's response limit. */
async function readRows<T>(query: { range(from: number, to: number): PromiseLike<ReadResult<T[]>> }): Promise<T[] | null> {
  const pageSize = 500;
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = read(await query.range(offset, offset + pageSize - 1));
    if (!page) return null;
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function loadGamePath(supabase: SupabaseClient, userId: string) {
  return read(await supabase.from("paths").select("id, dream").eq("user_id", userId).maybeSingle<GamePath>());
}

export async function loadGameAttempts(supabase: SupabaseClient, userId: string) {
  return (await readRows(supabase.from("lesson_attempts").select("lesson_id, correct, total, xp, created_at")
    .eq("user_id", userId).order("id").returns<GameAttempt[]>())) ?? [];
}

async function loadAttemptsForPath(supabase: SupabaseClient, userId: string, pathId: string | undefined) {
  if (!pathId) return [];
  const chapters = read(await supabase.from("path_chapters").select("id").eq("user_id", userId).eq("path_id", pathId).limit(1));
  return chapters?.length ? loadGameAttempts(supabase, userId) : [];
}

/** Read only the current learner's activity, using their own session and RLS. */
export async function loadGameProgress(
  supabase: SupabaseClient,
  userId: string,
  pathId: string | undefined,
  lessonAttempts = loadAttemptsForPath(supabase, userId, pathId),
) {
  const [steps, achievements, endorsements, applications, quizLessons, quizAttempts, attempts] = await Promise.all([
    pathId ? readRows(supabase.from("path_steps").select("done").eq("path_id", pathId).order("id")
      .returns<{ done: boolean }[]>()) : null,
    readRows(supabase.from("achievements").select("achieved_on").eq("user_id", userId).order("id")
      .returns<{ achieved_on: string }[]>()),
    readRows(supabase.from("endorsements").select("created_at, achievements!inner(user_id)")
      .eq("achievements.user_id", userId).order("id").returns<{ created_at: string }[]>()),
    readRows(supabase.from("applications").select("status, created_at").eq("applicant_id", userId).order("id")
      .returns<{ status: string; created_at: string }[]>()),
    readRows(supabase.from("quiz_lessons").select("id, step_id, lesson_no").eq("user_id", userId)
      .order("id").returns<QuizLessonKey[]>()),
    readRows(supabase.from("quiz_attempts").select("lesson_id, correct, total, xp, created_at").eq("user_id", userId)
      .order("id").returns<GameAttempt[]>()),
    lessonAttempts,
  ]);
  return calculateProgress({
    steps: steps ?? [],
    achievements: achievements ?? [],
    endorsements: endorsements ?? [],
    applications: applications ?? [],
    quiz: quizLessons && quizAttempts ? { lessons: quizLessons, attempts: quizAttempts } : null,
    learn: { attempts },
  });
}

export async function loadWeeklyLeague(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc("weekly_league");
  if (error) return { rows: [], status: isNotReady(error.code) ? "soon" : "error" } as const;

  const standings = [...((data ?? []) as LeagueRow[])].sort((a, b) => a.place - b.place);
  const rows = standings.slice(0, 10);
  const ownRow = standings.slice(10).find((row) => row.is_me);
  if (ownRow) rows.push(ownRow);
  return { rows, status: "ready" } as const;
}
