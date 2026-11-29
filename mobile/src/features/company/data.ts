import { supabase } from '@/lib/supabase';
import { LISTING_COLUMNS, type Listing } from '@/features/internships/listings';
import type { Message } from '@/features/messages/model';
import { conversationCounts } from './model';

export type Company = { id: string; name: string; about: string; website: string; created_by: string };
export type CompanyRow = Company & { live: number };
export type Owner = { user_id: string; full_name: string; avatar_path: string | null; is_creator: boolean };

/** The person's companies, oldest first, each with its live listings (website: src/lib/companies.ts). */
export async function loadCompanies(): Promise<CompanyRow[]> {
  const { data, error } = await supabase.from('companies').select('id, name, about, website, created_by')
    .order('created_at').order('id').returns<Company[]>();
  if (error) throw error;
  const list = data ?? [];
  if (list.length === 0) return [];
  const today = new Date().toISOString().slice(0, 10);
  const { data: live } = await supabase.from('listings').select('company_id').in('company_id', list.map(c => c.id))
    .eq('status', 'open').or(`closes_at.is.null,closes_at.gte.${today}`).returns<{ company_id: string }[]>();
  const counts = new Map<string, number>();
  for (const row of live ?? []) counts.set(row.company_id, (counts.get(row.company_id) ?? 0) + 1);
  return list.map(c => ({ ...c, live: counts.get(c.id) ?? 0 }));
}

export async function loadCompany(id: string): Promise<Company | null> {
  const { data, error } = await supabase.from('companies').select('id, name, about, website, created_by')
    .eq('id', id).maybeSingle<Company>();
  if (error) throw error;
  return data ?? null;
}

export async function loadOwners(id: string): Promise<Owner[]> {
  const { data, error } = await supabase.rpc('company_owners', { cid: id });
  if (error) throw error;
  return (data ?? []) as Owner[];
}

export async function loadOwnerCode(): Promise<string | null> {
  const { data, error } = await supabase.rpc('my_owner_code');
  if (error || typeof data !== 'string') return null;
  return data;
}

/** The company's listings and how many people wrote about each (the website's company page). */
export async function loadCompanyListings(id: string): Promise<{ listings: Listing[]; talking: Map<string, number> }> {
  const { data, error } = await supabase.from('listings').select(LISTING_COLUMNS).eq('company_id', id)
    .order('created_at', { ascending: false }).returns<Listing[]>();
  if (error) throw error;
  const { data: messages } = await supabase.from('messages').select('listing_id, sender_id').eq('company_id', id)
    .returns<{ listing_id: string | null; sender_id: string }[]>();
  return { listings: data ?? [], talking: conversationCounts(messages ?? []) };
}

/** The people who wrote to the company (one row each: the newest message and the person). */
export async function loadCompanyPeople(companyId: string, me: string): Promise<{ id: string; name: string; latest: Message }[]> {
  const { data } = await supabase.from('messages').select('id, sender_id, recipient_id, body, created_at, listing_id')
    .eq('company_id', companyId).order('created_at', { ascending: false }).limit(300).returns<Message[]>();
  const latest = new Map<string, Message>();
  for (const m of data ?? []) {
    const person = m.sender_id === me ? m.recipient_id : m.sender_id;
    if (person !== me && !latest.has(person)) latest.set(person, m);
  }
  const ids = [...latest.keys()];
  if (ids.length === 0) return [];
  const { data: people } = await supabase.from('profiles').select('id, full_name').in('id', ids).returns<{ id: string; full_name: string }[]>();
  const names = new Map((people ?? []).map(p => [p.id, p.full_name]));
  return ids.map(id => ({ id, name: names.get(id) ?? '—', latest: latest.get(id)! }));
}

/**
 * One conversation about a company: the messages of that company between the company and one person. The owner side
 * passes the candidate's id; the candidate side passes its own id (the owners are on the other end).
 */
export async function loadCompanyThread(companyId: string, person: string): Promise<Message[]> {
  const { data, error } = await supabase.from('messages')
    .select('id, sender_id, recipient_id, body, created_at, listing_id')
    .eq('company_id', companyId)
    .or(`sender_id.eq.${person},recipient_id.eq.${person}`)
    .order('created_at').returns<Message[]>();
  if (error) throw error;
  return data ?? [];
}

/** One listing for the edit form (the website's edit page reads the same columns). */
export async function loadListing(id: string): Promise<Listing | null> {
  const { data, error } = await supabase.from('listings').select(LISTING_COLUMNS).eq('id', id).maybeSingle<Listing>();
  if (error) throw error;
  return data ?? null;
}

/** The company name of a listing, for a candidate's screen (members only see the companies table). */
export async function loadListingCompanyName(listingId: string): Promise<string | null> {
  const { data } = await supabase.from('listings').select('company').eq('id', listingId).maybeSingle<{ company: string }>();
  return data?.company ?? null;
}
