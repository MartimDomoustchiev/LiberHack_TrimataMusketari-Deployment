import { canonicalJobUrl } from "@/lib/jobs/external";
import type { JobCardData } from "@/lib/jobs/cards";

/**
 * Merging the results of all sites and our own listings into one ranked list. Pure, no database: it runs in the
 * browser every time a site's results arrive, and again on the server in tests.
 *
 * - The same ad is often on several sites, so cards are de-duplicated by link, or by normalised title + company.
 *   The better copy stays and remembers the other sites in `alsoOn`.
 * - Sorted by compatibility (highest first; cards without a percentage after those with one), then newest first,
 *   then by site order. The result does not depend on the order the sites answered in.
 */

/** Words that only say how a company is registered. "Example Ltd" and "Example" are the same company. */
const COMPANY_FORMS = new Set(["ltd", "llc", "inc", "gmbh", "ood", "eood", "ad", "ead", "оод", "еоод", "ад", "еад", "ет", "сд"]);
/**
 * Gender tags in titles: "Developer (m/f/d)" is "Developer". Only these are removed: other bracketed words
 * ("Developer (Python)" and "Developer (Java)") name different jobs and must stay apart.
 */
const TITLE_NOISE = /(?<![\p{L}\p{N}])\(?\s*(?:m\/[fwd](?:\/[dfwm])?|f\/m\/d|w\/m\/d|м\/ж)\s*\)?(?![\p{L}\p{N}])/giu;

function words(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The key two copies of one ad share, or null when the company is unknown (then only the link can match). */
export function dedupeKey(title: string, company: string | null): string | null {
  if (!company) return null;
  const t = words(title.replace(TITLE_NOISE, " "));
  const c = words(company)
    .split(" ")
    .filter((w) => w && !COMPANY_FORMS.has(w))
    .join(" ");
  if (!t || !c) return null;
  return `${t}|${c}`;
}

function urlKey(card: JobCardData): string | null {
  return card.originalUrl ? canonicalJobUrl(card.originalUrl) : null;
}

/** How much a copy tells the reader. */
function completeness(card: JobCardData): number {
  return (card.percent !== null ? 4 : 0) + (card.salaryText ? 2 : 0) + (card.company ? 1 : 0) + (card.city ? 1 : 0) + (card.postedAt ? 1 : 0);
}

/** Does `candidate` replace `current` as the copy to show? Our own listing always wins; then the one with more details. */
function better(candidate: JobCardData, current: JobCardData): boolean {
  if (candidate.origin !== current.origin) return candidate.origin === "listing";
  return completeness(candidate) > completeness(current);
}

function postedTime(card: JobCardData): number {
  if (!card.postedAt) return Number.NEGATIVE_INFINITY;
  const t = Date.parse(card.postedAt);
  return Number.isFinite(t) ? t : Number.NEGATIVE_INFINITY;
}

/**
 * `sourceOrder` lists site ids (and "listing") in the order they win ties; unknown ones come last.
 * Input cards are not changed.
 */
export function mergeAndRank(cards: readonly JobCardData[], sourceOrder: readonly string[] = ["listing"]): JobCardData[] {
  const rank = (card: JobCardData) => {
    const i = sourceOrder.indexOf(card.source);
    return i === -1 ? sourceOrder.length : i;
  };
  // a fixed order first, so which copy wins never depends on which site answered first
  const input = [...cards].sort((a, b) => rank(a) - rank(b) || a.key.localeCompare(b.key));

  const kept: JobCardData[] = [];
  const byUrl = new Map<string, number>();
  const byKey = new Map<string, number>();

  for (const original of input) {
    const card: JobCardData = { ...original, alsoOn: [...original.alsoOn] };
    const url = urlKey(card);
    const key = dedupeKey(card.title, card.company);
    const index = (url !== null ? byUrl.get(url) : undefined) ?? (key !== null ? byKey.get(key) : undefined);

    if (index === undefined) {
      const at = kept.push(card) - 1;
      if (url !== null) byUrl.set(url, at);
      if (key !== null) byKey.set(key, at);
      continue;
    }

    const current = kept[index];
    if (current.key === card.key) continue; // the very same card twice
    const winner = better(card, current) ? card : current;
    const loser = winner === card ? current : card;
    const alsoOn = new Set([...winner.alsoOn, loser.siteName, ...loser.alsoOn]);
    alsoOn.delete(winner.siteName);
    kept[index] = { ...winner, alsoOn: [...alsoOn] };
    for (const k of [urlKey(winner), urlKey(loser)]) if (k !== null) byUrl.set(k, index);
    for (const k of [dedupeKey(winner.title, winner.company), dedupeKey(loser.title, loser.company)]) if (k !== null) byKey.set(k, index);
  }

  return kept.sort(
    (a, b) =>
      (b.percent ?? -1) - (a.percent ?? -1) ||
      postedTime(b) - postedTime(a) ||
      rank(a) - rank(b) ||
      a.title.localeCompare(b.title) ||
      a.key.localeCompare(b.key),
  );
}
