import { supabase } from '@/lib/supabase';
import { sofiaDate } from '@/lib/progress';
import { latestByPartner, latestListingsByPartner, type Message, type Partner } from './model';

const UUID = /^[0-9a-f-]{36}$/i;

/** The same query as the website's /messages page: your newest 200 messages, sent or received. */
async function readLatestMessages(userId: string, signal: AbortSignal) {
  const { data, error } = await supabase.from('messages')
    .select('*')
    .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
    .order('created_at', { ascending: false })
    .limit(200)
    .abortSignal(signal)
    .returns<Message[]>();
  if (error) throw error;
  return data;
}

export async function loadLatest(userId: string, signal: AbortSignal) {
  return latestByPartner(await readLatestMessages(userId, signal), userId);
}

type Listing = { id: string; title: string; employer_id: string; company: string };
type Application = { listing: Listing | null };
const LISTING_FIELDS = 'id, title, employer_id, company';

export type Conversation = { id: string; message: Message; partner: Partner | undefined; listing?: Listing };

export async function loadInbox(userId: string, signal: AbortSignal): Promise<Conversation[]> {
  const messages = await readLatestMessages(userId, signal);
  const latest = latestByPartner(messages, userId);
  if (!latest.size) return [];
  const listingIds = latestListingsByPartner(messages, userId);
  const [profiles, listings, applications] = await Promise.all([
    supabase.from('profiles').select('id, full_name, company_name, role, is_anonymous')
      .in('id', [...latest.keys()]).abortSignal(signal).returns<Partner[]>(),
    listingIds.size
      ? supabase.from('listings').select(LISTING_FIELDS).in('id', [...new Set(listingIds.values())])
          .abortSignal(signal).returns<Listing[]>()
      : { data: [] as Listing[] },
    supabase.from('applications').select(`listing:listings(${LISTING_FIELDS})`).eq('applicant_id', userId)
      .neq('status', 'withdrawn').order('created_at', { ascending: false }).limit(200)
      .abortSignal(signal).returns<Application[]>(),
  ]);

  const partners = new Map((profiles.data ?? []).map(person => [person.id, person]));
  const named = new Map((listings.data ?? []).map(listing => [listing.id, listing]));
  const inaccessible = [...new Set(listingIds.values())].filter(id => !named.has(id));
  if (inaccessible.length) {
    const { data } = await supabase.rpc('conversation_listing_details', { listing_ids: inaccessible })
      .abortSignal(signal);
    const archived = Array.isArray(data) ? data as Listing[] : [];
    for (const listing of archived) named.set(listing.id, listing);
  }
  const applied = new Map<string, Listing>();
  for (const { listing } of applications.data ?? []) {
    if (listing && !applied.has(listing.employer_id)) applied.set(listing.employer_id, listing);
  }
  const unnamed = [...latest].filter(([id, message]) => !('listing_id' in message) && !applied.has(id))
    .map(([id]) => id);
  const single = new Map<string, Listing | null>();
  if (unnamed.length) {
    const { data } = await supabase.from('listings').select(LISTING_FIELDS).in('employer_id', unnamed)
      .eq('status', 'open').or(`closes_at.is.null,closes_at.gte.${sofiaDate(new Date())}`)
      .abortSignal(signal).returns<Listing[]>();
    for (const listing of data ?? []) {
      single.set(listing.employer_id, single.has(listing.employer_id) ? null : listing);
    }
  }
  if (signal.aborted) throw new Error('aborted');

  return Array.from(latest, ([id, message]) => {
    const listing = named.get(listingIds.get(id) ?? '');
    return {
      id, message, partner: partners.get(id),
      listing: (listing?.employer_id === id || listing?.employer_id === userId ? listing : undefined)
        ?? applied.get(id) ?? single.get(id) ?? undefined,
    };
  });
}

export type Thread = { partner: Partner; messages: Message[] };

/** The website's /messages/[id] page: the other person, then every message between the two of you. */
export async function loadThread(userId: string, id: string, signal: AbortSignal, listingId?: string): Promise<Thread | null> {
  if (!UUID.test(id)) return null;
  const { data: profile, error: partnerError } = await supabase.from('profiles')
    .select('id, full_name, company_name, role, is_anonymous, avatar_path')
    .eq('id', id)
    .abortSignal(signal)
    .maybeSingle<Partner>();
  if (partnerError) throw partnerError;
  let partner = profile;
  if (!partner && listingId && UUID.test(listingId)) {
    const { data: listing } = await supabase.from('listings').select(LISTING_FIELDS)
      .eq('id', listingId).eq('employer_id', id).abortSignal(signal).maybeSingle<Listing>();
    if (listing) partner = { id, full_name: listing.company, company_name: listing.company, role: 'youth', is_anonymous: false };
  }
  if (!partner) return null;

  const outgoing = `and(sender_id.eq.${userId},recipient_id.eq.${id})`;
  const incoming = `and(sender_id.eq.${id},recipient_id.eq.${userId})`;
  const { data: messages, error } = await supabase.from('messages')
    .select('*')
    .or(`${outgoing},${incoming}`)
    .order('created_at')
    .abortSignal(signal)
    .returns<Message[]>();
  if (error) throw error;
  return { partner, messages };
}
