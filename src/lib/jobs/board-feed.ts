import type { SkillKey } from "@/lib/contracts";
import { isActiveJob } from "@/lib/jobs/activity";
import { toExternalCard, type JobCardData } from "@/lib/jobs/cards";
import { canonicalJobUrl } from "@/lib/jobs/external";
import type { ExternalJobRow } from "@/lib/jobs/types";

type RankedCard = { card: JobCardData; posted: number; fetched: number };

/** Fill the board with current dream matches first, then recent posts from any search. */
export function composeStoredJobCards({ dreamJobs, recentJobs, levels, now, siteName, limit = 30 }: {
  dreamJobs: ExternalJobRow[];
  recentJobs: ExternalJobRow[];
  levels: Map<SkillKey, number>;
  now: Date;
  siteName: (source: ExternalJobRow["source"]) => string;
  limit?: number;
}): { cards: JobCardData[]; hasDreamMatches: boolean } {
  const seen = new Set<string>();
  const newestFirst = (a: RankedCard, b: RankedCard) =>
    b.posted - a.posted || b.fetched - a.fetched || a.card.key.localeCompare(b.card.key);
  const rank = (a: RankedCard, b: RankedCard) =>
    (levels.size ? (b.card.percent ?? -1) - (a.card.percent ?? -1) : 0) || newestFirst(a, b);

  function select(jobs: ExternalJobRow[], count: number, compare: typeof rank): RankedCard[] {
    if (count <= 0) return [];
    return jobs.flatMap(job => {
      if (!isActiveJob(job, now)) return [];
      const url = canonicalJobUrl(job.url);
      if (!url) return [];
      const card = toExternalCard(job, levels, siteName(job.source));
      return [{
        card: { ...card, href: url, originalUrl: url, percent: levels.size ? card.percent : null },
        posted: job.postedAt ? Date.parse(job.postedAt) : -Infinity,
        fetched: Date.parse(job.fetchedAt),
      }];
    }).sort(compare).filter(({ card }) => {
      if (seen.has(card.href)) return false;
      seen.add(card.href);
      return true;
    }).slice(0, count);
  }

  const matched = select(dreamJobs, limit, rank);
  const recent = select(recentJobs, limit - matched.length, newestFirst).sort(rank);
  return { cards: [...matched, ...recent].map(({ card }) => card), hasDreamMatches: matched.length > 0 };
}
