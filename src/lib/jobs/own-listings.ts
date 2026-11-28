import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { todayInSofia } from "@/lib/dates";
import type { ListingLike } from "@/lib/jobs/cards";
import { LISTING_CARD_COLUMNS, applyBoardFilters, isMissingTable, parseFilters, searchWords, type ListingCard } from "@/lib/listings";

/**
 * Our own listings are the sixth source: answered straight from the database, no actor. It reads them the way
 * the board (`/internships`) does: through the signed-in user's own client (RLS decides what they may see) and with
 * the board's own filters (`applyBoardFilters`), once for internships and once for jobs.
 */
export async function searchOwnListings(supabase: SupabaseClient, keyword: string, limit = 10): Promise<ListingLike[]> {
  // a keyword without a usable word ("c#", "go") would make the board filters return every listing: show none instead
  const { words, category } = searchWords(keyword);
  if (words.length === 0 && !category) return [];

  const today = todayInSofia();
  const filters = parseFilters({ q: keyword });
  const kinds = ["internship", "job"] as const;
  const results = await Promise.all(
    kinds.map((kind) =>
      applyBoardFilters(supabase.from("listings").select(LISTING_CARD_COLUMNS), { ...filters, kind }, today)
        .order("created_at", { ascending: false })
        .limit(limit)
        .returns<ListingCard[]>(),
    ),
  );

  const rows: ListingCard[] = [];
  for (const { data, error } of results) {
    if (error) {
      if (!isMissingTable(error)) console.error("[jobs] own listings failed", error.code);
      continue;
    }
    rows.push(...(data ?? []));
  }
  return rows
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
    .map((l) => ({ id: l.id, title: l.title, company: l.company, city: l.city, kind: l.kind, paid: l.paid, pay_text: l.pay_text, skills: l.skills ?? [], created_at: l.created_at }));
}
