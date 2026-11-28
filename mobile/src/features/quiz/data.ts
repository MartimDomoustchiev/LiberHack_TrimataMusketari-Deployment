import { supabase } from '@/lib/supabase';
import {
  isMissingTable, type QuizAttemptRow, type QuizData, type QuizHeartsRow, type QuizLessonRow,
} from './model';

type Page<T> = { data: T[] | null; error: { code: string } | null };

/** PostgREST limits each response. XP and unlocks need the entire history, including older replays. */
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

export async function loadQuiz(userId: string): Promise<QuizData | null> {
  const [lessons, attempts, hearts] = await Promise.all([
    allPages((first, last) => supabase.from('quiz_lessons').select('id, step_id, lesson_no').eq('user_id', userId)
      .order('created_at').order('id').range(first, last).returns<QuizLessonRow[]>()),
    allPages((first, last) => supabase.from('quiz_attempts').select('lesson_id, correct, total, xp, created_at')
      .eq('user_id', userId).order('created_at').order('id').range(first, last).returns<QuizAttemptRow[]>()),
    supabase.from('quiz_hearts').select('hearts, updated_at').eq('user_id', userId).maybeSingle<QuizHeartsRow>(),
  ]);
  if (isMissingTable(lessons.error) || isMissingTable(attempts.error) || isMissingTable(hearts.error)) return null;
  if (lessons.error) throw lessons.error;
  if (attempts.error) throw attempts.error;
  if (hearts.error) throw hearts.error;
  return { lessons: lessons.data ?? [], attempts: attempts.data ?? [], hearts: hearts.data ?? null };
}
