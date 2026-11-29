import { supabase } from '@/lib/supabase';
import type { Achievement, PathStep } from './model';

// Reads mirror the website: src/app/log/page.tsx, src/app/path/page.tsx and, for endorsements,
// the achievement query of src/app/profile/[id]/page.tsx (row-level security applies to all of them).

const ACHIEVEMENTS_WITH_ENDORSEMENTS =
  '*, endorsements(*, endorser:profiles!endorser_id(id, role, full_name, headline, avatar_path, is_anonymous))';

async function loadSteps(path: { id: string } | null): Promise<PathStep[]> {
  if (!path) return [];
  const result = await supabase
    .from('path_steps')
    .select('*')
    .eq('path_id', path.id)
    .order('position')
    .returns<PathStep[]>();
  if (result.error) throw result.error;
  return result.data ?? [];
}

export type LogData = { achievements: Achievement[]; steps: PathStep[] };

export async function loadLog(userId: string): Promise<LogData> {
  const [items, path] = await Promise.all([
    supabase
      .from('achievements')
      .select(ACHIEVEMENTS_WITH_ENDORSEMENTS)
      .eq('user_id', userId)
      .order('achieved_on', { ascending: false })
      .returns<Achievement[]>(),
    supabase.from('paths').select('id').eq('user_id', userId).eq('is_active', true).maybeSingle(),
  ]);
  if (items.error) throw items.error;
  if (path.error) throw path.error;
  return { achievements: items.data ?? [], steps: await loadSteps(path.data) };
}

export type LinkedAchievement = Pick<Achievement, 'id' | 'step_id' | 'title'>;
export type PathData = {
  path: { id: string; dream: string } | null;
  steps: PathStep[];
  achievements: LinkedAchievement[];
};

export async function loadPath(userId: string): Promise<PathData> {
  const [path, items] = await Promise.all([
    supabase.from('paths').select('id, dream').eq('user_id', userId).eq('is_active', true).maybeSingle(),
    supabase
      .from('achievements')
      .select('id, step_id, title')
      .eq('user_id', userId)
      .returns<LinkedAchievement[]>(),
  ]);
  if (path.error) throw path.error;
  if (items.error) throw items.error;
  return { path: path.data, achievements: items.data ?? [], steps: await loadSteps(path.data) };
}
