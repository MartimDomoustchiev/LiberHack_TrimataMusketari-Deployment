import { supabase } from '@/lib/supabase';
import { LISTING_COLUMNS, type Listing } from '@/features/internships/listings';
import { conversationCounts } from './model';

export type CompanyData = { listings: Listing[]; talking: Map<string, number> };

/**
 * The person's own listings and how many people wrote about each (website: src/app/company/page.tsx). Row security
 * lets everyone read their own listings; the conversation counts need messages.listing_id (migration 71) and are
 * left out when that column is missing.
 */
export async function loadCompany(userId: string): Promise<CompanyData> {
  const { data, error } = await supabase.from('listings').select(LISTING_COLUMNS)
    .eq('employer_id', userId).order('created_at', { ascending: false }).returns<Listing[]>();
  if (error) throw error;
  const listings = data ?? [];
  if (!listings.length) return { listings, talking: new Map() };
  const { data: messages } = await supabase.from('messages').select('listing_id, sender_id')
    .eq('recipient_id', userId).in('listing_id', listings.map(l => l.id))
    .returns<{ listing_id: string | null; sender_id: string }[]>();
  return { listings, talking: conversationCounts(messages ?? []) };
}
