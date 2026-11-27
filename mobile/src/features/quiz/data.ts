import { supabase } from '@/lib/supabase';
import {
  isMissingTable, type QuizAttemptRow, type QuizData, type QuizHeartsRow, type QuizLessonRow,
} from './model';

/**
 * The user's own quiz rows (row-level security: own rows only; all writes happen on the server).
 * Columns mirror what the website's server actions read (src/app/actions/quiz.ts) and nothing more:
 * the questions themselves are fetched only through startLesson.
 * Returns null while the quiz tables don't exist yet (migration 16 not run), so the rest of the app
 * keeps working; any other error is thrown like the app's other reads.
 */
export async function loadQuiz(userId: string): Promise<QuizData | null> {
  const [lessons, attempts, hearts] = await Promise.all([
    supabase
      .from('quiz_lessons')
      .select('id, step_id, lesson_no')
      .eq('user_id', userId)
      .returns<QuizLessonRow[]>(),
    supabase
      .from('quiz_attempts')
      .select('lesson_id, correct, total, xp, created_at')
      .eq('user_id', userId)
      .returns<QuizAttemptRow[]>(),
    supabase.from('quiz_hearts').select('hearts, updated_at').eq('user_id', userId).maybeSingle<QuizHeartsRow>(),
  ]);
  if (isMissingTable(lessons.error) || isMissingTable(attempts.error) || isMissingTable(hearts.error)) return null;
  if (lessons.error) throw lessons.error;
  if (attempts.error) throw attempts.error;
  if (hearts.error) throw hearts.error;
  return { lessons: lessons.data ?? [], attempts: attempts.data ?? [], hearts: hearts.data ?? null };
}
