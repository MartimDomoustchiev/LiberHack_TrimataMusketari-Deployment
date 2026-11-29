import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Dict } from "@/lib/i18n/dictionaries";
import { MatchBadge } from "@/components/match-badge";
import { companyInitials, daysAgo, formatPay, isFresh, type ListingCard } from "@/lib/listings";
import "@/styles/jobs.css";

export const listingAction = "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border px-3 text-sm font-semibold text-heading transition active:scale-[.97] motion-reduce:active:scale-100 hover:border-heading/40";

const LOGO_TONES = [
  "bg-flame-soft text-flame-ink",
  "bg-lagoon-soft text-lagoon-ink",
  "bg-sun-soft text-sun-ink",
  "bg-night-soft text-night-ink",
  "bg-success-soft text-success",
  "bg-peach-soft text-peach-ink",
];

/** Company "logo": initials on a stable colour. Decorative, the name is always shown next to it. */
export function CompanyLogo({ name, size = 44 }: { name: string; size?: number }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden="true"
      className={`jb-logo inline-flex shrink-0 items-center justify-center rounded-xl border border-border font-heading font-bold ${LOGO_TONES[h % LOGO_TONES.length]}`}
      style={{ width: size, height: size, fontSize: `max(0.75rem, ${size * 0.34}px)` }}
    >
      {companyInitials(name)}
    </span>
  );
}

/** "Pixel Studio · Sofia · €7/h" */
export function listingMeta(l: Pick<ListingCard, "company" | "city" | "workplace" | "paid" | "pay_text">, t: Dict, withCompany = true): string {
  const J = t.jobs;
  const place = l.workplace === "remote" ? J.workplace.remote : l.city || J.workplace[l.workplace];
  const pay = formatPay(l, t, J.paid);
  return [withCompany ? l.company : null, place, pay].filter(Boolean).join(" · ");
}

export function postedLabel(iso: string, t: Dict): string {
  const d = daysAgo(iso);
  if (d === 0) return t.jobs.postedToday;
  if (d === 1) return t.jobs.postedYesterday;
  return t.jobs.postedDaysAgo(d);
}

function MatchPill({ pct, t }: { pct: number; t: Dict }) {
  return <MatchBadge pct={pct} text={t.jobs.matchBadge(pct)} className="px-2.5 py-1 text-xs" />;
}

/** "New": a dot that sends out one soft ring, once. */
function NewMark({ label, className }: { label: string; className: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-bold text-flame-ink ${className}`}>
      <span className="jb-dot jb-pop" aria-hidden="true" />
      {label}
    </span>
  );
}

/** One row on the board. The whole row is clickable through the title link. */
export function ListingRow({ l, t, match }: { l: ListingCard; t: Dict; match?: number | null }) {
  const fresh = isFresh(l.created_at);
  return (
    <li className="jb-row jb-press relative flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 sm:gap-4 sm:px-5">
      <CompanyLogo name={l.company} />
      <div className="min-w-0 flex-1">
        <h3 className="font-heading text-base font-bold leading-snug text-heading sm:text-lg">
          <Link href={`/internships/${l.id}`} prefetch={false} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand">
            {l.title}
          </Link>
        </h3>
        <p className="mt-0.5 text-sm text-muted">{listingMeta(l, t)}</p>
        <p className="mt-2 flex flex-wrap gap-1.5 sm:hidden">
          {fresh && <NewMark label={t.jobs.isNew} className="text-xs" />}
          {typeof match === "number" && match > 0 && <MatchPill pct={match} t={t} />}
        </p>
      </div>
      <div className="hidden shrink-0 items-center gap-3 sm:flex">
        {typeof match === "number" && match > 0 && <MatchPill pct={match} t={t} />}
        {fresh && <NewMark label={t.jobs.isNew} className="text-sm" />}
        <span aria-hidden="true" className="jb-chip inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-sm font-semibold text-heading">
          {t.jobs.viewRole} <ArrowRight size={14} />
        </span>
      </div>
    </li>
  );
}

/** Card for the home page's latest listings. */
export function ListingTile({ l, t }: { l: ListingCard; t: Dict }) {
  return (
    <article className="jb-row jb-press relative flex w-full flex-col rounded-2xl border border-border bg-surface p-4 max-lg:w-[18.5rem] sm:max-lg:w-80">
      <div className="flex flex-1 items-start gap-3">
        <CompanyLogo name={l.company} size={40} />
        <div className="min-w-0 wrap-anywhere">
          <h3 className="font-heading text-base font-bold leading-snug text-heading">
            <Link href={`/internships/${l.id}`} prefetch={false} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand">
              {l.title}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-foreground">{l.company}</p>
          <p className="text-sm text-muted">{listingMeta(l, t, false)}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border pt-3">
        <span className="flex items-center gap-1.5 text-xs font-bold text-flame-ink">
          <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
          {postedLabel(l.created_at, t)}
        </span>
        <span aria-hidden="true" className="jb-chip inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-heading">
          {t.jobs.viewRole} <ArrowRight size={13} />
        </span>
      </div>
    </article>
  );
}

