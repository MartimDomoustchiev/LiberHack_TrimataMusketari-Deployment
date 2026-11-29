import Link from "next/link";
import { CompanyLogo, listingMeta } from "@/components/listing-ui";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { CareerDict } from "@/lib/i18n/career";
import type { PositionItem } from "@/lib/career/positions";
import "@/styles/career.css";

const scoreTone = (percent: number) => (percent >= 70 ? "bg-success" : percent >= 40 ? "bg-sun" : "bg-night");

/** The pill turns amber at 40 and green at 70, the same steps as the match pill on the board (listing-ui.tsx). */
function MatchPill({ percent, label, className = "" }: { percent: number; label: string; className?: string }) {
  const tone = percent >= 70 ? "bg-success-soft text-success" : percent >= 40 ? "bg-sun-soft text-sun-ink" : "bg-night-soft text-night-ink";
  return <span className={`w-fit shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tone} ${className}`}>{label}</span>;
}

/**
 * One recommended position: company logo, title (the whole row is the link), place and pay, the match, and
 * (in the roomier "career" variant) the skills still missing. Server component; all text comes in as props.
 *
 * Layout: one grid with ONE match pill. On a phone it sits under the text (column 2, row 2) so a long title keeps its
 * width; from sm up it moves to the right-hand column of the first row.
 */
export function PositionRow({ item, t, c, compact = false }: { item: PositionItem; t: Dict; c: CareerDict; compact?: boolean }) {
  const l = item.listing;
  const missing = item.compat.gaps.slice(0, 3).map((g) => g.label);
  return (
    <li
      className={`relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-2xl border border-border bg-surface lift hover:border-heading/30 sm:grid-cols-[auto_minmax(0,1fr)_auto] ${
        compact ? "p-3" : "p-4 sm:gap-x-4 sm:px-5"
      }`}
    >
      <div className="row-span-2 self-start sm:row-span-1 sm:self-center">
        <CompanyLogo name={l.company} size={compact ? 36 : 44} />
      </div>
      <div className="min-w-0">
        <h3 className="font-heading text-base font-bold leading-snug text-heading">
          <Link
            href={`/internships/${l.id}`}
            prefetch={false}
            className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand"
          >
            {l.title}
          </Link>
        </h3>
        <p className="mt-0.5 text-sm text-muted">{listingMeta(l, t)}</p>
        {!compact && missing.length > 0 && <p className="mt-1 text-xs text-muted">{c.positions.toLearn(missing.join(", "))}</p>}
      </div>
      <MatchPill percent={item.percent} label={c.positions.match(item.percent)} className="col-start-2 justify-self-start sm:col-start-3 sm:row-start-1 sm:justify-self-end" />
      {/* the match as a thin bar on the bottom edge: it grows from the left when the row arrives (decorative, the pill says it in words) */}
      <span aria-hidden="true" className={`cr-score ${scoreTone(item.percent)}`} style={{ width: `calc((100% - 2rem) * ${Math.max(0, Math.min(100, item.percent)) / 100})` }} />
    </li>
  );
}

/** A titled list of positions. `id` ties the heading to the list for screen readers. */
export function PositionList({
  id,
  title,
  hint,
  items,
  t,
  c,
  compact = false,
}: {
  id: string;
  title: string;
  hint?: string;
  items: PositionItem[];
  t: Dict;
  c: CareerDict;
  compact?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={`font-heading font-bold text-heading ${compact ? "text-lg" : "text-xl sm:text-2xl"}`}>
        {title}
      </h2>
      {hint && !compact && <p className="mt-1 text-sm text-muted">{hint}</p>}
      <ul className={`stagger ${compact ? "mt-3" : "mt-4"} space-y-2.5`}>
        {items.map((item) => (
          <PositionRow key={item.listing.id} item={item} t={t} c={c} compact={compact} />
        ))}
      </ul>
    </section>
  );
}
