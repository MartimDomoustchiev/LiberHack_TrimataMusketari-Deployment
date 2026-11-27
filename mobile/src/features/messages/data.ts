import { supabase } from '@/lib/supabase';
import { latestByPartner, type Message, type Partner } from './model';

const UUID = /^[0-9a-f-]{36}$/i;

/** The same query as the website's /messages page: your newest 200 messages, sent or received. */
export async function loadLatest(userId: string, signal: AbortSignal) {
  const { data, error } = await supabase.from('messages')
    .select('*')
    .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
    .order('created_at', { ascending: false })
    .limit(200)
    .abortSignal(signal)
    .returns<Message[]>();
  if (error) throw error;
  return latestByPartner(data, userId);
}

export type Conversation = { id: string; message: Message; partner: Partner | undefined };

export async function loadInbox(userId: string, signal: AbortSignal): Promise<Conversation[]> {
  const latest = await loadLatest(userId, signal);
  if (!latest.size) return [];
  const { data } = await supabase.from('profiles')
    .select('id, full_name, company_name, role, is_anonymous')
    .in('id', [...latest.keys()])
    .abortSignal(signal)
    .returns<Partner[]>();
  if (signal.aborted) throw new Error('aborted');
  // like the website, a missing profile shows as "Someone" instead of failing the whole inbox
  const partners = new Map((data ?? []).map(person => [person.id, person]));
  return Array.from(latest, ([id, message]) => ({ id, message, partner: partners.get(id) }));
}

export type Thread = { partner: Partner; messages: Message[] };

/** The website's /messages/[id] page: the other person, then every message between the two of you. */
export async function loadThread(userId: string, id: string, signal: AbortSignal): Promise<Thread | null> {
  if (!UUID.test(id)) return null;
  const { data: partner, error: partnerError } = await supabase.from('profiles')
    .select('id, full_name, company_name, role, is_anonymous, avatar_path')
    .eq('id', id)
    .abortSignal(signal)
    .maybeSingle<Partner>();
  if (partnerError) throw partnerError;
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
