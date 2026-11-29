import { loadLearn } from '@/features/learn/data';
import type { LearnData } from '@/features/learn/model';
import { loadQuiz } from '@/features/quiz/data';
import type { QuizData } from '@/features/quiz/model';
import { supabase } from '@/lib/supabase';

export type Profile = {
  first_name: string | null; role: 'youth' | 'employer' | 'experienced'; onboarded: boolean;
  /** Set in Settings: a person with a company gets "My company" (there are no separate employer accounts). */
  company_name?: string | null;
};
export type Step = { id: string; position: number; title: string; description: string; done: boolean };
export type AppData = {
  profile: Profile; path: { id: string; dream: string } | null; steps: Step[];
  achievements: { id: string; title: string; achieved_on: string }[];
  endorsements: { id: string; achievement_id: string; created_at: string }[];
  applications: { id: string; status: string; created_at: string; updated_at: string }[];
  /** Quiz lessons, attempts and hearts; null until the quiz tables exist on the database. */
  quiz: QuizData | null;
  /** The v3 learning path (chapters, lessons); null for a v2 path, or while the v3 tables don't exist on the database. */
  learn: LearnData | null;
};
export async function loadData(userId: string): Promise<AppData> {
  const [profile, path, achievements, applications, quiz] = await Promise.all([
    supabase.from('profiles').select('first_name, role, onboarded, company_name').eq('id', userId).single(),
    supabase.from('paths').select('id, dream').eq('user_id', userId).eq('is_active', true).maybeSingle(),
    supabase.from('achievements').select('id, title, achieved_on').eq('user_id', userId),
    supabase.from('applications').select('id, status, created_at, updated_at').eq('applicant_id', userId),
    loadQuiz(userId),
  ]);
  if (profile.error) throw profile.error;
  if (path.error) throw path.error;
  if (achievements.error) throw achievements.error;
  if (applications.error) throw applications.error;
  const ids = achievements.data.map(a => a.id);
  const [steps, learn] = await Promise.all([
    path.data ? supabase.from('path_steps').select('id, position, title, description, done').eq('path_id', path.data.id).order('position') : null,
    loadLearn(userId, path.data),
  ]);
  if (steps?.error) throw steps.error;
  const endorsements = ids.length ? await supabase.from('endorsements').select('id, achievement_id, created_at').in('achievement_id', ids) : null;
  if (endorsements?.error) throw endorsements.error;
  return {
    profile: profile.data as Profile, path: path.data, steps: steps?.data ?? [], achievements: achievements.data,
    endorsements: endorsements?.data ?? [], applications: applications.data, quiz, learn,
  };
}
export async function setStepDone(stepId: string, done: boolean): Promise<void> {
  const { error } = await supabase.from('path_steps').update({ done }).eq('id', stepId);
  if (error) throw error;
}
