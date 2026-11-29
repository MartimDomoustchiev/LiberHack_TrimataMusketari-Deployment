/**
 * Reads for the internships feature, straight from Supabase with the user's session (row-level
 * security applies). Each query mirrors the website page named next to it, with the same columns.
 */
import { sofiaDate } from '@/lib/progress';
import { supabase } from '@/lib/supabase';
import {
  applyBoardFilters, hoursAgoIso, isUuid, LISTING_CARD_COLUMNS, LISTING_COLUMNS, mapMatchCount, NEW_HOURS,
  PAGE_SIZE, TRACKER_EMBED,
  type ApplicationStatus, type Filters, type Listing, type ListingCard, type TrackerListing,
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
  application: { id: string; status: ApplicationStatus } | null;
  saved: boolean;
  openRoles: number;
  /** What the company says about itself (company_card, migration 74); empty before it or when it is not hiring. */
  about: string;
  website: string;
};

/** A listing with the person's application, saved state and the company's open roles (website: /internships/[id]). */
export async function loadDetail(id: string, userId: string): Promise<Detail | null> {
  if (!isUuid(id)) return null;
  const listing = checked(
    await supabase.from('listings').select(LISTING_COLUMNS).eq('id', id).maybeSingle<Listing>(),
  );
  if (!listing) return null;
  const [application, saved, roles, card] = await Promise.all([
    supabase.from('applications').select('id, status').eq('listing_id', id).eq('applicant_id', userId)
      .maybeSingle<{ id: string; status: ApplicationStatus }>(),
    supabase.from('saved_listings').select('listing_id').eq('listing_id', id).eq('user_id', userId)
      .maybeSingle(),
    supabase.from('listings').select('id', { count: 'exact', head: true })
      .eq('employer_id', listing.employer_id).eq('status', 'open'),
    supabase.rpc('company_card', { uid: listing.employer_id }),
  ]);
  if (roles.error) throw roles.error;
  // the card is optional: no function yet, or nothing written, just shows nothing
  const cardRow = Array.isArray(card.data) ? card.data[0] : null;
  return {
    listing,
    application: checked(application),
    saved: Boolean(checked(saved)),
    openRoles: roles.count ?? 0,
    about: String(cardRow?.about ?? '').trim(),
    website: String(cardRow?.website ?? '').trim(),
  };
}

export type Cv = { summary: string; bullets: { text: string }[]; skills: string[] };
export type ApplyData = { listing: Listing; applied: boolean; cv: Cv | null; me: Me };

/** What the apply screen needs (website: /internships/[id]/apply). */
export async function loadApply(id: string, userId: string): Promise<ApplyData | null> {
  if (!isUuid(id)) return null;
  const [listing, existing, cv, me] = await Promise.all([
    supabase.from('listings').select(LISTING_COLUMNS).eq('id', id).maybeSingle<Listing>(),
    supabase.from('applications').select('id').eq('listing_id', id).eq('applicant_id', userId).maybeSingle(),
    supabase.from('cvs').select('summary, bullets, skills').eq('user_id', userId).maybeSingle<Cv>(),
    loadMe(userId),
  ]);
  const row = checked(listing);
  if (!row) return null;
  return { listing: row, applied: Boolean(checked(existing)), cv: checked(cv), me };
}

export type ApplicationRow = {
  id: string;
  status: ApplicationStatus;
  created_at: string;
  listing: TrackerListing;
};
export type SavedRow = { created_at: string; listing: TrackerListing };

/** Applications and saved listings, newest first (website: src/app/applications/page.tsx). */
export async function loadTracker(userId: string): Promise<{ applications: ApplicationRow[]; saved: SavedRow[] }> {
  const [applications, saved] = await Promise.all([
    supabase.from('applications').select(`id, status, created_at, ${TRACKER_EMBED}`).eq('applicant_id', userId)
      .order('created_at', { ascending: false })
      .returns<(Omit<ApplicationRow, 'listing'> & { listing: TrackerListing | null })[]>(),
    supabase.from('saved_listings').select(`created_at, ${TRACKER_EMBED}`).eq('user_id', userId)
      .order('created_at', { ascending: false })
      .returns<{ created_at: string; listing: TrackerListing | null }[]>(),
  ]);
  const visible = <T extends { listing: TrackerListing | null }>(row: T): row is T & { listing: TrackerListing } =>
    row.listing !== null;
  return {
    applications: (checked(applications) ?? []).filter(visible),
    saved: (checked(saved) ?? []).filter(visible),
  };
}

/**
 * The Map card's count. Same listings as the website dashboard's "Internships for you" (the 40 newest
 * live ones, minus those already applied to), counted when they match the person's skills or dream.
 */
export async function loadMapCount(userId: string, dream: string): Promise<number> {
  const [roles, applied, me] = await Promise.all([
    supabase.from('listings').select(LISTING_CARD_COLUMNS).eq('status', 'open')
      .or(`closes_at.is.null,closes_at.gte.${sofiaDate(new Date())}`)
      .order('created_at', { ascending: false })
      .limit(40)
      .returns<ListingCard[]>(),
    supabase.from('applications').select('listing_id').eq('applicant_id', userId)
      .returns<{ listing_id: string }[]>(),
    loadMe(userId),
  ]);
  const ids = (checked(applied) ?? []).map(row => row.listing_id);
  return mapMatchCount(checked(roles) ?? [], ids, me.skills, dream);
}
