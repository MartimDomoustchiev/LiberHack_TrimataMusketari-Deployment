import { supabase } from '@/lib/supabase';
import { existingBullets, type Cv, type Source } from './model';

// The same public projection as the website's src/lib/profile-columns.ts.
const profileColumns = [
  'id, role, full_name, first_name, middle_name, last_name, headline, bio, city, company_name',
  'declared_skills, skills, open_to, is_discoverable, onboarded, created_at, is_verified',
  'plan, avatar_path, is_anonymous',
].join(', ');

type Header = { full_name: string; headline: string; city: string };

export async function loadCv(userId: string) {
  const [profile, cv, achievements] = await Promise.all([
    supabase.from('profiles').select(profileColumns).eq('id', userId).single<Header>(),
    supabase.from('cvs').select('*').eq('user_id', userId).maybeSingle<Cv>(),
    supabase.from('achievements').select('*').eq('user_id', userId)
      .order('achieved_on', { ascending: false }).returns<Source[]>(),
  ]);
  if (profile.error) throw profile.error;
  if (cv.error) throw cv.error;
  if (achievements.error) throw achievements.error;

  return {
    profile: profile.data,
    cv: cv.data && { ...cv.data, bullets: existingBullets(cv.data.bullets, achievements.data) },
    achievements: achievements.data,
  };
}

export type CvPageData = Awaited<ReturnType<typeof loadCv>>;
