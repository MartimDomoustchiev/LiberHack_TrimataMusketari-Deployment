import { supabase } from '@/lib/supabase';
import {
  isProfileId, networkable, otherId, relationshipWith, sofiaDay,
  type Connection, type Identity, type ListingCard, type Person,
} from './model';

// Same columns as the website: PROFILE_COLUMNS (src/lib/profile-columns.ts) and
// LISTING_CARD_COLUMNS (src/lib/listings.ts).
const PROFILE_COLUMNS = 'id, role, full_name, first_name, middle_name, last_name, headline, bio, city, '
  + 'company_name, declared_skills, skills, open_to, is_discoverable, onboarded, created_at, '
  + 'is_verified, plan, avatar_path, is_anonymous';
const ENDORSER = 'endorser:profiles!endorser_id(id, role, full_name, headline, avatar_path, is_anonymous)';
const LISTING_CARD_COLUMNS = 'id, employer_id, company, title, category, kind, city, workplace, schedule, '
  + 'is_summer, paid, pay_text, skills, created_at';

/** The connections query failed: the website shows "the network is not available right now". */
export class NetworkUnavailable extends Error {}

export type NetworkData = {
  me: Person;
  byId: Map<string, Person>;
  rows: Connection[];
  people: Person[];
};

/** Mirrors src/app/network/page.tsx. Only the connections query is required; the rest fall back to empty. */
export async function loadNetwork(viewer: string): Promise<NetworkData> {
  const [mine, links, visible, path] = await Promise.all([
    supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', viewer).single<Person>(),
    supabase.from('connections').select('*')
      .or(`requester_id.eq.${viewer},addressee_id.eq.${viewer}`).returns<Connection[]>(),
    // people I can find: visible young people and mentors (never employers, never me)
    supabase.from('profiles').select(PROFILE_COLUMNS)
      .eq('is_discoverable', true)
      .eq('onboarded', true)
      .in('role', ['youth', 'experienced'])
      .or('role.eq.youth,is_verified.eq.true')
      .neq('id', viewer)
      .order('created_at', { ascending: false })
      .limit(200)
      .returns<Person[]>(),
    supabase.from('paths').select('dream').eq('user_id', viewer).maybeSingle(),
  ]);
  if (mine.error) throw mine.error;
  if (links.error) throw new NetworkUnavailable(links.error.message);
  const rows = links.data ?? [];
  const people = visible.data ?? [];

  // profiles of people in my requests and connections (RLS shows the ones I'm allowed to see)
  const linked = [...new Set(rows.map(row => otherId(viewer, row)))];
  const related = linked.length
    ? await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', linked).returns<Person[]>()
    : { data: [] as Person[] };
  const ids = [...new Set([...people.map(person => person.id), ...linked])];
  const dreams = ids.length
    ? await supabase.from('paths').select('user_id, dream').in('user_id', ids)
    : { data: [] as { user_id: string; dream: string }[] };

  const dreamOf = new Map((dreams.data ?? []).map(row => [row.user_id as string, row.dream as string]));
  const byId = new Map<string, Person>();
  for (const person of [...people, ...(related.data ?? [])]) {
    byId.set(person.id, { ...person, dream: dreamOf.get(person.id) ?? null });
  }
  return {
    me: { ...mine.data, dream: path.data?.dream ?? null },
    byId,
    rows,
    people: people.map(person => byId.get(person.id)!),
  };
}

type Endorser = Identity & { headline: string };
export type Achievement = {
  id: string;
  title: string;
  description: string;
  achieved_on: string;
  skills: string[];
  proof_url: string | null;
  endorsements: { id: string; endorser_id: string; comment: string; endorser: Endorser | null }[] | null;
};
type CareerPath = { id: string; dream: string; path_steps: { id: string; done: boolean }[] | null };

export type PersonPage = {
  person: Person;
  path: CareerPath | null;
  achievements: Achievement[];
  roles: ListingCard[];
  state: ReturnType<typeof relationshipWith> | null;
};

/**
 * Mirrors src/app/profile/[id]/page.tsx for a young viewer: everything is read with their session,
 * so RLS decides what is visible. Returns null when the profile does not exist or is hidden.
 */
export async function loadPerson(viewer: string, id: string): Promise<PersonPage | null> {
  if (!isProfileId(id)) return null;
  const result = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', id).maybeSingle<Person>();
  if (result.error) throw result.error;
  const person = result.data;
  if (!person) return null;
  // the (more) stack admits young people only, and they can always network
  const showControls = viewer !== id && networkable(person);
  const none = { data: [], error: null };
  const between = `and(requester_id.eq.${viewer},addressee_id.eq.${id}),`
    + `and(requester_id.eq.${id},addressee_id.eq.${viewer})`;
  const [path, achievements, links, roles] = await Promise.all([
    supabase.from('paths').select('id, dream, path_steps(id, done)').eq('user_id', id).maybeSingle<CareerPath>(),
    supabase.from('achievements')
      .select(`*, endorsements(*, ${ENDORSER})`)
      .eq('user_id', id)
      .order('achieved_on', { ascending: false })
      .returns<Achievement[]>(),
    showControls
      ? supabase.from('connections').select('*')
        .or(between)
        .returns<Connection[]>()
      : none,
    person.role === 'employer'
      ? supabase.from('listings').select(LISTING_CARD_COLUMNS)
        .eq('employer_id', id)
        .eq('status', 'open')
        .or(`closes_at.is.null,closes_at.gte.${sofiaDay()}`)
        .order('created_at', { ascending: false })
        .returns<ListingCard[]>()
      : none,
  ]);
  // as on the website, an optional section that fails to load never hides the rest of the profile
  return {
    person,
    path: path.data ?? null,
    achievements: achievements.data ?? [],
    roles: (roles.data ?? []) as ListingCard[],
    state: showControls && !links.error ? relationshipWith(viewer, id, (links.data ?? []) as Connection[]) : null,
  };
}
