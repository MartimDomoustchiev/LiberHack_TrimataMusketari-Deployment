import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Check, ChevronRight, Search, X } from "lucide-react";
import { ClearNotice } from "@/components/clear-notice";
import { ListingRow } from "@/components/listing-ui";
import { OtherSitesSection } from "@/components/career/other-sites-section";
import { PositionsSection } from "@/components/career/positions-section";
import { btnLg, chip, textLink } from "@/components/ui";
import { getOptionalUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import {
  CATEGORIES,
  CITIES,
  LISTING_CARD_COLUMNS,
  NEW_HOURS,
  PAGE_SIZE,
  applyBoardFilters,
  boardHref,
  isMissingTable,
  parseFilters,
  hoursAgoIso,
  skillMatch,
  type ListingCard,
} from "@/lib/listings";
import { todayInSofia } from "@/lib/dates";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.nav.internships, description: t.jobs.promoBody };
}

const field = "flex min-w-0 flex-1 flex-col px-5 pt-2 text-left";
const fieldLabel = "text-xs font-semibold text-heading";
// text-base on phones: iOS zooms the page when a field with smaller text gets focus
const fieldInput = "h-11 min-h-11 w-full min-w-0 rounded-lg bg-transparent text-base text-foreground placeholder:text-muted focus-visible:-outline-offset-2 lg:text-[0.95rem]";

export default async function InternshipsPage({ searchParams }: PageProps<"/internships">) {
  const [sp, { t }, { supabase, profile }] = await Promise.all([searchParams, getT(), getOptionalUser()]);
  const J = t.jobs;
  const f = parseFilters(sp);
  const today = todayInSofia();

  const from = (f.page - 1) * PAGE_SIZE;
  // the list and the "new" count use the same filters, so the two numbers describe the same listings
  const [{ data, count, error }, fresh] = await Promise.all([
    applyBoardFilters(supabase.from("listings").select(LISTING_CARD_COLUMNS, { count: "exact" }), f, today)
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1)
      .returns<ListingCard[]>(),
    applyBoardFilters(supabase.from("listings").select("id", { count: "exact", head: true }), f, today).gte("created_at", hoursAgoIso(NEW_HOURS)),
  ]);
  if (error && !isMissingTable(error)) console.error("[board]", error.code, error.message);
  const listings = data ?? [];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const mySkills = profile && profile.role !== "employer" ? profile.skills : null;
  const anyFilter = Boolean(f.q || f.category || f.city || f.remote || f.paid || f.summer || f.part || f.full);
  // Работа is one page: our listings and the posts from other job sites (signed-in learners only)
  const others = profile && profile.role !== "employer" ? <OtherSitesSection supabase={supabase} userId={profile.id} /> : null;
  const otherSitesFirst = listings.length === 0 && !anyFilter;
  const toggles = [
    { key: "remote", label: J.workplace.remote },
    { key: "paid", label: J.paid },
    { key: "summer", label: J.summer },
    { key: "part", label: J.schedule.part_time },
    { key: "full", label: J.schedule.full_time },
  ] as const;

  return (
    <div className="mx-auto max-w-5xl">
      {sp.notice === "employers" && (
        <>
          <ClearNotice />
          <p role="status" className="mb-5 rounded-2xl bg-surface-2 px-4 py-3 text-center text-heading">{J.employersOnlyNotice}</p>
        </>
      )}
      <nav aria-label={J.breadcrumb} className="flex items-center gap-1.5 text-sm text-muted">
        <Link href="/" className={`${textLink} hover:text-heading`}>{J.home}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page" className="text-heading">{J.kinds[f.kind]}</span>
      </nav>

      <header className="mt-4 text-center">
        <p className="text-lg font-semibold text-heading">{J.boardEyebrow}</p>
        <h1 className="mt-1 text-4xl font-bold sm:text-5xl">{J.kinds[f.kind]}</h1>
        <p className="mt-3 text-foreground">{J.boardCounts(total, fresh.count ?? 0)}</p>
      </header>

      {/* internships / entry-level jobs */}
      <div className="mt-6 flex justify-center">
        <div className="inline-flex rounded-full bg-surface-2 p-1" role="group" aria-label={J.type}>
          {(["internship", "job"] as const).map((k) => (
            <Link
              key={k}
              href={boardHref({ ...f, kind: k, page: 1 })}
              prefetch={false}
              aria-current={f.kind === k ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full px-4 py-2 text-center text-sm font-bold transition sm:px-5 sm:text-base ${f.kind === k ? "bg-heading text-surface" : "text-heading hover:bg-surface"}`}
            >
              {J.kinds[k]}
            </Link>
          ))}
        </div>
      </div>

      {/* search bar */}
      <form action="/internships" className="mx-auto mt-6 flex max-w-4xl flex-col overflow-hidden rounded-3xl border border-border bg-surface shadow-card sm:flex-row sm:items-center sm:rounded-full sm:pr-2">
        {f.kind === "job" && <input type="hidden" name="kind" value="job" />}
        {toggles.map(({ key }) => (f[key] ? <input key={key} type="hidden" name={key} value="1" /> : null))}
        <label className={`${field} cursor-text`}>
          <span className={fieldLabel}>{J.keywords}</span>
          <input name="q" defaultValue={f.q} maxLength={80} placeholder={J.keywordsPh} className={fieldInput} />
        </label>
        <span className="mx-5 h-px bg-border sm:mx-0 sm:h-10 sm:w-px" aria-hidden="true" />
        <label className={`${field} cursor-pointer`}>
          <span className={fieldLabel}>{J.category}</span>
          <select name="category" defaultValue={f.category} className={`${fieldInput} cursor-pointer`}>
            <option value="">{J.allCategories}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{J.categories[c]}</option>
            ))}
          </select>
        </label>
        <span className="mx-5 h-px bg-border sm:mx-0 sm:h-10 sm:w-px" aria-hidden="true" />
        <label className={`${field} cursor-text`}>
          <span className={fieldLabel}>{J.location}</span>
          <input name="city" defaultValue={f.city} maxLength={60} list="board-cities" placeholder={J.anywhere} className={fieldInput} />
          <datalist id="board-cities">
            {CITIES.map((c) => <option key={c} value={c} />)}
          </datalist>
        </label>
        <button
          type="submit"
          className="m-2 inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-brand px-5 font-bold text-brand-fg transition hover:brightness-110 sm:m-0 sm:size-12 sm:px-0"
          aria-label={J.search}
        >
          <Search size={20} aria-hidden="true" />
          <span className="sm:sr-only">{J.search}</span>
        </button>
      </form>

      {/* quick filters */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <span className="mr-1 text-sm font-bold text-heading">{J.filters}</span>
        {toggles.map(({ key, label }) => (
          <Link key={key} href={boardHref(f, { [key]: !f[key] })} prefetch={false} className={chip(f[key])}>
            {f[key] && <Check size={14} strokeWidth={3} aria-hidden="true" />}
            {label}
          </Link>
        ))}
        {anyFilter && (
          <Link href={boardHref({ ...f, q: "", category: "", city: "", remote: false, paid: false, summer: false, part: false, full: false })} className="inline-flex min-h-10 items-center gap-1 px-2 text-sm font-semibold text-muted hover:text-heading">
            <X size={14} aria-hidden="true" /> {J.clear}
          </Link>
        )}
      </div>

      {/* while our own board is empty, the posts from other job sites come first */}
      {otherSitesFirst && others}

      {/* results */}
      <section aria-labelledby="results" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="results" className="text-2xl font-bold sm:text-3xl">
            {f.category ? J.categories[f.category] : J.recent[f.kind]}{" "}
            <span className="text-sm font-normal text-muted">{J.outOf(total)}</span>
          </h2>
          {profile && profile.role !== "employer" && (
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link href="/applications" className={`${textLink} text-sm font-bold text-brand hover:underline`}>{J.myApplications} →</Link>
            </span>
          )}
        </div>

        {error && isMissingTable(error) ? (
          <p className="mt-6 rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-muted">{J.notReady}</p>
        ) : listings.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
            <p className="font-heading text-xl font-bold text-heading">{J.emptyTitle}</p>
            <p className="mx-auto mt-1 max-w-md text-muted">{J.emptyBody}</p>
            {anyFilter && (
              <Link href={boardHref({ ...f, q: "", category: "", city: "", remote: false, paid: false, summer: false, part: false, full: false })} className={`${textLink} mt-4 font-bold text-brand hover:underline`}>
                {J.clear}
              </Link>
            )}
          </div>
        ) : (
          <ul className="mt-5 space-y-3">
            {listings.map((l, i) => (
              <Fragmentish key={l.id} showPromo={!profile && i === 2} t={t}>
                <ListingRow l={l} t={t} match={mySkills && l.skills.length ? skillMatch(l.skills, mySkills).pct : null} />
              </Fragmentish>
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav aria-label={J.pageOf(f.page, pages)} className="mt-8 flex items-center justify-center gap-3">
            {f.page > 1 && (
              <Link href={boardHref(f, { page: f.page - 1 })} prefetch={false} className={chip()} rel="prev">← {J.prev}</Link>
            )}
            <span className="text-sm text-muted">{J.pageOf(f.page, pages)}</span>
            {f.page < pages && (
              <Link href={boardHref(f, { page: f.page + 1 })} prefetch={false} className={chip()} rel="next">{J.next} →</Link>
            )}
          </nav>
        )}
      </section>
      {!otherSitesFirst && others}
      {profile && <PositionsSection userId={profile.id} variant="internships" />}
    </div>
  );
}

/** A row, plus the sign-up card after the third row for signed-out visitors (like a classic board). */
function Fragmentish({ children, showPromo, t }: { children: ReactNode; showPromo: boolean; t: Awaited<ReturnType<typeof getT>>["t"] }) {
  return (
    <>
      {children}
      {showPromo && (
        <li className="flex flex-col gap-4 rounded-2xl border border-line-warm bg-sand-soft p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div>
            <p className="font-heading text-2xl font-bold text-heading sm:text-3xl">{t.jobs.promoTitle}</p>
            <p className="mt-1 text-foreground">{t.jobs.promoBody}</p>
          </div>
          <Link href="/signup" className={`${btnLg} shrink-0`}>
            {t.jobs.promoCta} <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </li>
      )}
    </>
  );
}
