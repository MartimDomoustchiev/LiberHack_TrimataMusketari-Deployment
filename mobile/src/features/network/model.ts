// Pure network logic, mirroring the website: src/app/network/page.tsx (search, suggestions, reasons),
// src/lib/types.ts (canNetwork, connectionState) and src/lib/anonymous.ts (shownName, avatarUrl).
// No React Native imports here, so it is unit tested in mobile/tests/network-model.test.ts.

export type Role = 'youth' | 'experienced' | 'employer';

export type Identity = {
  id: string;
  role: Role;
  full_name: string;
  is_anonymous?: boolean;
  avatar_path?: string | null;
};

export type Person = Identity & {
  headline: string;
  bio: string;
  company_name: string;
  city: string;
  skills: string[];
  open_to: string[];
  is_discoverable: boolean;
  is_verified?: boolean;
  plan?: string;
  dream?: string | null;
};

export type Connection = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'accepted' | 'pending' | 'declined';
  note: string;
  created_at?: string;
};

export function isAnonymous(person: Identity, viewer: string) {
  return Boolean(person.is_anonymous) && person.id !== viewer && person.role !== 'employer';
}

export function displayName(person: Identity, viewer: string, anonymous: string) {
  return isAnonymous(person, viewer) ? anonymous : person.full_name;
}

/** Public URL of a photo in the avatars bucket, or null (show initials) when there is none or it is hidden. */
export function avatarUrl(base: string | undefined, person: Identity, viewer: string) {
  if (!base || !person.avatar_path || isAnonymous(person, viewer)) return null;
  return `${base.replace(/\/$/, '')}/storage/v1/object/public/avatars/${person.avatar_path}`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2);
  return letters.toUpperCase();
}

export const isVerified = (person: { is_verified?: boolean }) => person.is_verified ?? true;

/** Young people and verified mentors can connect with each other. */
export function networkable(person: Pick<Person, 'role' | 'is_verified'>) {
  return person.role === 'youth' || (person.role === 'experienced' && isVerified(person));
}

export function otherId(me: string, row: Connection) {
  return row.requester_id === me ? row.addressee_id : row.requester_id;
}

export function groupConnections(me: string, rows: Connection[]) {
  return {
    connections: rows.filter(row => row.status === 'accepted'),
    incoming: rows.filter(row => row.addressee_id === me && row.status === 'pending'),
    sent: rows.filter(row => row.requester_id === me && row.status !== 'accepted'),
  };
}

/** How the viewer relates to one person (website: connectionState). */
export function relationship(me: string, row?: Connection) {
  if (!row) return { kind: 'none' } as const;
  if (row.status === 'accepted') return { kind: 'connected', id: row.id } as const;
  // a declined request still looks "sent" to the sender, so a decline is never announced
  if (row.requester_id === me) {
    return { kind: 'sent', id: row.id, cancellable: row.status === 'pending' } as const;
  }
  // the receiver can still accept a request they declined earlier
  return { kind: 'incoming', id: row.id, note: row.note, declinedBefore: row.status === 'declined' } as const;
}

export type Relationship = ReturnType<typeof relationship>;

export function relationshipWith(me: string, other: string, rows: Connection[]) {
  return relationship(me, rows.find(row => otherId(me, row) === other));
}

function words(text: string) {
  return text.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter(word => word.length > 2);
}

/** Why this person is a good match (website: reasons), also used to rank suggestions. */
export function match(me: Person, person: Person) {
  const mySkills = new Set(me.skills.map(skill => skill.toLowerCase()));
  const shared = person.skills.filter(skill => mySkills.has(skill.toLowerCase())).length;
  const otherDream = words(person.dream ?? '');
  const dream = words(me.dream ?? '').some(word => otherDream.includes(word));
  const city = !!me.city && !!person.city && me.city.trim().toLowerCase() === person.city.trim().toLowerCase();
  const mentor = me.role === 'youth' && person.role === 'experienced';
  return { dream, shared, city, mentor, score: 3 * Number(dream) + shared + Number(city) + Number(mentor) };
}

export type Match = ReturnType<typeof match>;

type ReasonLabels = { sameDream: string; sameCity: string; mentor: string; sharedSkills: (n: number) => string };

/** The tags in the website's order: same dream, shared skills, same city, mentor. */
export function matchTags(result: Match, labels: ReasonLabels) {
  const tags: string[] = [];
  if (result.dream) tags.push(labels.sameDream);
  if (result.shared > 0) tags.push(labels.sharedSkills(result.shared));
  if (result.city) tags.push(labels.sameCity);
  if (result.mentor) tags.push(labels.mentor);
  return tags;
}

export type RoleFilter = '' | 'experienced' | 'youth';

/** Search and suggestions exactly as the website's "Find people" section. */
export function discover(me: Person, people: Person[], linked: Set<string>, query: string, role: RoleFilter) {
  const tokens = words(query.trim().slice(0, 100));
  return people.filter(person => {
    // suggestions (no search) skip people already in your requests or connections
    if (!role && !tokens.length && linked.has(person.id)) return false;
    if (role && person.role !== role) return false;
    const searchable = [
      displayName(person, me.id, ''), person.headline, person.city, person.dream ?? '', ...person.skills,
    ];
    const text = searchable.join(' ').toLowerCase();
    return tokens.every(word => text.includes(word));
  }).map(person => ({ person, match: match(me, person) }))
    .sort((a, b) => b.match.score - a.match.score)
    .slice(0, 24);
}

// Bridge fields: the names the website's forms send (src/app/actions/network.ts, reports.ts).
export const NOTE_MAX = 300;
export const REASON_MAX = 500;
export const requestFields = (id: string, note: string) =>
  ({ addressee_id: id, note: note.trim().slice(0, NOTE_MAX) });
export const responseFields = (id: string, accept: boolean) => ({ id, accept: accept ? '1' : '0' });
export const removeFields = (id: string) => ({ id });
export const reportFields = (id: string, reason: string) =>
  ({ reported_id: id, target: 'profile', reason: reason.trim().slice(0, REASON_MAX) });

export const isProfileId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export function sofiaDay(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Sofia', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

/** "12 март 2026" / "12 March 2026" for a YYYY-MM-DD date. */
export function formatDay(language: 'bg' | 'en', day: string) {
  const date = new Date(`${day.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  const text = new Intl.DateTimeFormat(language === 'bg' ? 'bg-BG' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(date);
  return text.replace(/\s*г\.$/, '');
}

export type ListingCard = {
  id: string;
  company: string;
  title: string;
  city: string;
  workplace: string;
  paid: boolean;
  pay_text: string;
  created_at: string;
};

type MetaLabels = { workplace: Record<string, string>; paid: string; unpaid: string };

/** Company · place · pay, as the website's listingMeta. */
export function listingMeta(listing: ListingCard, labels: MetaLabels) {
  const place = listing.workplace === 'remote'
    ? labels.workplace.remote
    : listing.city || labels.workplace[listing.workplace];
  const pay = listing.paid ? (listing.pay_text.trim() || labels.paid) : labels.unpaid;
  return [listing.company, place, pay].filter(Boolean).join(' · ');
}

/** Listings younger than 48 hours are marked "new" (website: NEW_HOURS). */
export const isFresh = (iso: string, now = Date.now()) => now - Date.parse(iso) < 48 * 3_600_000;
