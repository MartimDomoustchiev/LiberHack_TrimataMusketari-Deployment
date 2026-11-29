/**
 * Reads for the internships feature, straight from Supabase with the user's session (row-level
 * security applies). Each query mirrors the website page named next to it, with the same columns.
 */
import { sofiaDate } from '@/lib/progress';
import { supabase } from '@/lib/supabase';
import {
  applyBoardFilters, hoursAgoIso, isUuid, LISTING_CARD_COLUMNS, LISTING_COLUMNS, mapMatchCount, NEW_HOURS,
  PAGE_SIZE,
  type Filters, type Listing, type ListingCard,
} from './listings';

function checked<T>(response: { data: T; error: unknown }): T {
  if (response.error) throw response.error;
  return response.data;
}

/** The person's own name, headline and skills (website: profile from getOptionalUser / requireOnboarded). */
export type Me = { full_name: string; headline: string; skills: string[] };

export async function loadMe(userId: string): Promise<Me> {
  const result = await supabase.from('profiles').select('full_name, headline, skills').eq('id', userId)
    .single<{ full_name: string | null; headline: string | null; skills: string[] | null }>();
  const row = checked(result);
  if (!row) throw new Error('profile missing');
  return { full_name: row.full_name ?? '', headline: row.headline ?? '', skills: row.skills ?? [] };
}

export type BoardPage = { rows: ListingCard[]; total: number; fresh: number; more: boolean };

/** One page of the board, plus the "N open · M new" counts (website: src/app/internships/page.tsx). */
export async function loadBoard(filters: Filters, page: number): Promise<BoardPage> {
  const today = sofiaDate(new Date());
  const from = page * PAGE_SIZE;
  const list = applyBoardFilters(
    supabase.from('listings').select(LISTING_CARD_COLUMNS, { count: 'exact' }), filters, today,
  )
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, from + PAGE_SIZE - 1)
    .returns<ListingCard[]>();
  const freshCount = page === 0
    ? applyBoardFilters(supabase.from('listings').select('id', { count: 'exact', head: true }), filters, today)
      .gte('created_at', hoursAgoIso(NEW_HOURS))
    : null;
  const [result, fresh] = await Promise.all([list, freshCount]);
  const rows = checked(result) ?? [];
  if (fresh?.error) throw fresh.error;
  const total = result.count ?? 0;
  return { rows, total, fresh: fresh?.count ?? 0, more: from + rows.length < total && rows.length > 0 };
}

export type Detail = {
  listing: Listing;
  openRoles: number;
  /** What the company says about itself (company_card, migration 74); empty before it or when it is not hiring. */
  about: string;
  website: string;
};

/** A listing with the company's open roles and what the company says about itself (website: /internships/[id]). */
export async function loadDetail(id: string, userId: string): Promise<Detail | null> {
  if (!isUuid(id)) return null;
  const listing = checked(
    await supabase.from('listings').select(LISTING_COLUMNS).eq('id', id).maybeSingle<Listing>(),
  );
  if (!listing) return null;
  const [roles, card] = await Promise.all([
    supabase.from('listings').select('id', { count: 'exact', head: true })
      .eq('employer_id', listing.employer_id).eq('status', 'open'),
    supabase.rpc('company_card', { uid: listing.employer_id }),
  ]);
  if (roles.error) throw roles.error;
  // the card is optional: no function yet, or nothing written, just shows nothing
  const cardRow = Array.isArray(card.data) ? card.data[0] : null;
  return {
    listing,
    openRoles: roles.count ?? 0,
    about: String(cardRow?.about ?? '').trim(),
    website: String(cardRow?.website ?? '').trim(),
  };
}

export type Cv = { summary: string; bullets: { text: string }[]; skills: string[] };
export type ApplyData = { listing: Listing; cv: Cv | null; me: Me };

/** What the apply screen needs (website: /internships/[id]/apply). */
export async function loadApply(id: string, userId: string): Promise<ApplyData | null> {
  if (!isUuid(id)) return null;
  const [listing, cv, me] = await Promise.all([
    supabase.from('listings').select(LISTING_COLUMNS).eq('id', id).maybeSingle<Listing>(),
    supabase.from('cvs').select('summary, bullets, skills').eq('user_id', userId).maybeSingle<Cv>(),
    loadMe(userId),
  ]);
  const row = checked(listing);
  if (!row) return null;
  return { listing: row, cv: checked(cv), me };
}

/**
 * The Map card's count. Same listings as the website dashboard's "Internships for you" (the 40 newest
 * live ones), counted when they match the person's skills or dream.
 */
export async function loadMapCount(userId: string, dream: string): Promise<number> {
  const [roles, me] = await Promise.all([
    supabase.from('listings').select(LISTING_CARD_COLUMNS).eq('status', 'open')
      .or(`closes_at.is.null,closes_at.gte.${sofiaDate(new Date())}`)
      .order('created_at', { ascending: false })
      .limit(40)
      .returns<ListingCard[]>(),
    loadMe(userId),
  ]);
  return mapMatchCount(checked(roles) ?? [], me.skills, dream);
}
