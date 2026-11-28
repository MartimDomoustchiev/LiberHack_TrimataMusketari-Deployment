import { supabase } from '@/lib/supabase';
import { isMissingTable } from '../quiz/model';
import type { ChapterRow, LearnData, LessonRow, LoadedAttemptRow, ProgressRow, StepRow } from './model';

// Reads mirror the website: src/app/path/path-data.ts (row-level security applies to all of them).

type Page<T> = { data: T[] | null; error: { code: string } | null };

/** PostgREST limits each response; a long attempt history must not hide an earlier completion. */
async function allPages<T>(read: (first: number, last: number) => PromiseLike<Page<T>>): Promise<Page<T>> {
  const rows: T[] = [];
  const size = 500;
  for (;;) {
    const page = await read(rows.length, rows.length + size - 1);
    if (page.error) return page;
    rows.push(...(page.data ?? []));
    if ((page.data?.length ?? 0) < size) return { data: rows, error: null };
  }
}

/** The tables (or a column) are not on this database yet: same as "no v3 path", like the website does. */
function notReady(error: { code: string } | null | undefined): boolean {
  return isMissingTable(error) || error?.code === '42703';
}

/**
 * The signed-in user's v3 path (chapters, steps, lessons and what they did), or null when they have none: a v2 path
 * keeps the quiz map, and so does a database that does not have the v3 tables yet. Any other error is thrown, like
 * every other read of the app.
 */
export async function loadLearn(userId: string, path: { id: string; dream: string } | null): Promise<LearnData | null> {
  if (!path) return null;
  const chapters = await allPages((first, last) => supabase.from('path_chapters')
    .select('id, sort_order, job_level, title, goal, test_out')
    .eq('user_id', userId).eq('path_id', path.id).order('id').range(first, last).returns<ChapterRow[]>());
  if (notReady(chapters.error)) return null;
  if (chapters.error) throw chapters.error;
  if (!chapters.data?.length) return null;

  const [steps, lessons, attempts, progress, interviews] = await Promise.all([
    allPages((first, last) => supabase.from('path_steps')
      .select('id, chapter_id, position, title, description, done')
      .eq('path_id', path.id).order('id').range(first, last).returns<StepRow[]>()),
    allPages((first, last) => supabase.from('path_lessons').select('id, step_id, sort_order, title')
      .eq('user_id', userId).order('id').range(first, last).returns<LessonRow[]>()),
    allPages((first, last) => supabase.from('lesson_attempts').select('lesson_id, correct, total, xp, created_at')
      .eq('user_id', userId).order('id').range(first, last).returns<LoadedAttemptRow[]>()),
    allPages((first, last) => supabase.from('lesson_progress').select('lesson_id, status')
      .eq('user_id', userId).order('lesson_id').range(first, last).returns<ProgressRow[]>()),
    allPages((first, last) => supabase.from('chapter_interviews').select('chapter_id')
      .eq('user_id', userId).eq('passed', true).order('id').range(first, last).returns<{ chapter_id: string }[]>()),
  ]);
  for (const result of [steps, lessons, attempts, progress, interviews]) {
    if (notReady(result.error)) return null;
    if (result.error) throw result.error;
  }
  return {
    path,
    chapters: chapters.data,
    steps: steps.data ?? [],
    lessons: lessons.data ?? [],
    attempts: attempts.data ?? [],
    progress: progress.data ?? [],
    passedChapterIds: (interviews.data ?? []).map(row => row.chapter_id),
  };
}
