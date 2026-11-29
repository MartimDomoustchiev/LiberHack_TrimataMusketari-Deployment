import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Tag, textLink } from "@/components/ui";
import { formatDay } from "@/lib/dates";
import { cardsBg, cardsEn } from "@/lib/i18n/career/cards";
import type { JobsLabels } from "@/lib/i18n/career/jobs";
import type { JobCardData } from "@/lib/jobs/cards";
import { fill, formatSalaryText, validDate } from "@/lib/jobs/format";
import { safeHttpsUrl } from "@/lib/jobs/urls";
import "@/styles/career.css";

/** Match badge. The colour is never the only signal: the number is always written out. */
function MatchPill({ percent, labels }: { percent: number; labels: JobsLabels }) {
  const tone = percent >= 70 ? "bg-success-soft text-success" : percent >= 40 ? "bg-sun-soft text-sun-ink" : "bg-night-soft text-night-ink";
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tone}`} aria-label={fill(labels.cardMatchAria, { n: percent })}>
      {fill(labels.cardMatch, { n: percent })}
    </span>
  );
}

/**
 * One result card: the site's name, the title (a link to our own page for the job), company, city and pay, the
 * match percentage when we can tell, and a link to the ORIGINAL post on the other site.
 * Scraped text is only ever rendered as plain text (React escapes it) and has been shortened already; the original
 * link is https only and opens in a new tab. Usable from client and server components (no hooks).
 */
export function JobCard({ card, labels, locale, preferOriginal = false }: {
  card: JobCardData; labels: JobsLabels; locale: string; preferOriginal?: boolean;
}) {
  const { salaryPeriods, salaryWords } = /^bg(?:-|$)/i.test(locale) ? cardsBg : cardsEn;
  const meta = [card.company, card.city, formatSalaryText(card.salaryText, salaryPeriods, salaryWords)].filter(Boolean).join(" · ");
  const posted = validDate(card.postedAt);
  // checked again at render time: the card came over the network, and only https links may open another site
  const original = safeHttpsUrl(card.originalUrl);
  const openOriginal = preferOriginal && original;
  return (
    <li className="lift relative rounded-2xl border border-border bg-surface p-4 pb-5 shadow-card hover:border-heading/30 sm:p-5 sm:pb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-[1_1_12rem]">
          <p className="flex flex-wrap items-center gap-2">
            <Tag>{card.siteName}</Tag>
            {posted && <span className="text-xs text-muted">{fill(labels.cardPosted, { date: formatDay(locale, posted) })}</span>}
          </p>
          <h3 className="mt-2 break-words font-heading text-lg font-bold leading-snug text-heading">
            <Link href={openOriginal || card.href} prefetch={false}
              target={openOriginal ? "_blank" : undefined} rel={openOriginal ? "noopener noreferrer" : undefined}
              className={`${textLink} underline-offset-4 hover:underline focus-visible:underline`}>
              {card.title}
            </Link>
          </h3>
          {meta && <p className="mt-0.5 break-words text-sm text-muted">{meta}</p>}
        </div>
        {card.percent !== null && <MatchPill percent={card.percent} labels={labels} />}
      </div>
      {card.alsoOn.length > 0 && <p className="mt-2 text-xs text-muted">{fill(labels.cardAlsoOn, { sites: card.alsoOn.join(", ") })}</p>}
      {original && (
        <p className="mt-3">
          <a
            href={original}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={fill(labels.cardOriginalAria, { site: card.siteName })}
            className={`${textLink} gap-1.5 text-sm font-bold text-heading underline-offset-4 hover:underline focus-visible:underline`}
          >
            {labels.cardOriginal}
            <ExternalLink size={14} className="shrink-0" aria-hidden="true" />
          </a>
        </p>
      )}
      {/* the match as a thin bar on the bottom edge: it grows from the left when the card arrives (decorative, the pill says it in words) */}
      {card.percent !== null && (
        <span
          aria-hidden="true"
          className={`cr-score ${card.percent >= 70 ? "bg-success" : card.percent >= 40 ? "bg-sun" : "bg-night"}`}
          style={{ width: `calc((100% - 2rem) * ${Math.max(0, Math.min(100, card.percent)) / 100})` }}
        />
      )}
    </li>
  );
}
