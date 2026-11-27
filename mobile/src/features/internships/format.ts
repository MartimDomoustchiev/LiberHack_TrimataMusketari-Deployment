import { formatPay, type Listing } from './listings';
import { cityName, type InternshipStrings } from './strings';

type Language = 'bg' | 'en';
type MetaListing = Pick<Listing, 'city' | 'workplace' | 'paid' | 'pay_text'>;

/** Where the work happens: "Remote", or "Hybrid · Sofia" (website: listing detail "place"). */
export function placeLabel(listing: Pick<Listing, 'city' | 'workplace'>, s: InternshipStrings, language: Language) {
  if (listing.workplace === 'remote') return s.workplace.remote;
  return [s.workplace[listing.workplace], cityName(language, listing.city)].filter(Boolean).join(' · ');
}

/** "Sofia · Hybrid · 1200 BGN per month" for cards and the tracker. */
export function listingMeta(listing: MetaListing, s: InternshipStrings, language: Language): string {
  const city = listing.workplace === 'remote' ? '' : cityName(language, listing.city);
  const pay = formatPay(listing, language, { paid: s.paid, unpaid: s.unpaid });
  return [city, s.workplace[listing.workplace], pay].filter(Boolean).join(' · ');
}
