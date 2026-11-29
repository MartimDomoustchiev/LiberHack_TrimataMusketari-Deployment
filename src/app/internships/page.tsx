import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { ClearNotice } from "@/components/clear-notice";
import { ListingRow } from "@/components/listing-ui";
import { OtherSitesSection } from "@/components/career/other-sites-section";
import { JobLinkForm } from "@/components/career/job-link-form";
import { ListingSuggestions } from "@/components/career/listing-suggestions";
import { loadCareerPaths } from "@/lib/career/career-tab";
import { getCareerT } from "@/lib/career/t";
import { rankListings, type ListingRow as CareerListingRow } from "@/lib/career/listing-match";
import { isV3Enabled } from "@/lib/contracts/flags";
import { normalizeSkill } from "@/lib/contracts/skills";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PositionsSection } from "@/components/career/positions-section";
import { btnLg, chip } from "@/components/ui";
import { getOptionalUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import {
  LISTING_CARD_COLUMNS,
  NEW_HOURS,
  PAGE_SIZE,
  applyBoardFilters,
  boardHref,
  isMissingTable,
  parseFilters,
  hoursAgoIso,
  skillMatch,
  type Filters,
  type ListingCard,
} from "@/lib/listings";
import { todayInSofia } from "@/lib/dates";
import "@/styles/jobs.css";

// Paste-a-link reads a job post on this page: the action may take up to about two minutes.
export const maxDuration = 150;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.nav.internships, description: t.jobs.promoBody };
}

export default async function InternshipsPage({ searchParams }: PageProps<"/internships">) {
  const [sp, { t }, { supabase, profile }] = await Promise.all([searchParams, getT(), getOptionalUser()]);
  const J = t.jobs;
  // one board: internships only. Old links with a job type, category or city still open it, without those filters.
  const f: Filters = { ...parseFilters(sp), kind: "internship", category: "", city: "" };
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
  // Работа is one page: our listings and the posts from other job sites (signed-in learners only)
  const others = profile && profile.role !== "employer" ? <OtherSitesSection supabase={supabase} userId={profile.id} /> : null;
  const otherSitesFirst = listings.length === 0 && !f.q;

  return (
    <div className="mx-auto max-w-5xl">
      {sp.notice === "employers" && (
        <>
          <ClearNotice />
          <p role="status" className="mb-5 rounded-2xl bg-surface-2 px-4 py-3 text-center text-heading">{J.employersOnlyNotice}</p>
        </>
      )}

      <header className="stagger relative isolate mt-4 text-center">
        {/* soft shapes drifting behind the title (decorative) */}
        <div className="jb-ambient" aria-hidden="true"><i /><i /><i /></div>
        <p className="text-lg font-semibold text-heading">{J.boardEyebrow}</p>
        <h1 className="mt-1 text-4xl font-bold sm:text-5xl">{J.kinds.internship}</h1>
        <p className="mt-3 text-foreground">{J.boardCounts(total, fresh.count ?? 0)}</p>
      </header>

      {profile && profile.role !== "employer" && isV3Enabled() && (
        <JobsForYou supabase={supabase} userId={profile.id} selectedPathId={typeof sp.path === "string" ? sp.path : null} />
      )}

      {/* while our own board is empty, the posts from other job sites come first */}
      {otherSitesFirst && others}

      {error && isMissingTable(error) ? (
        <p className="mt-10 rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-muted">{J.notReady}</p>
      ) : listings.length > 0 ? (
        <section aria-labelledby="results" className="mt-10">
          <h2 id="results" className="text-2xl font-bold sm:text-3xl">
            {J.recent.internship}{" "}
            <span className="text-sm font-normal text-muted">{J.outOf(total)}</span>
          </h2>

          <ul className="stagger mt-5 space-y-3">
            {listings.map((l, i) => (
              <Fragmentish key={l.id} showPromo={!profile && i === 2} t={t}>
                <ListingRow l={l} t={t} match={mySkills && l.skills.length ? skillMatch(l.skills, mySkills).pct : null} />
              </Fragmentish>
            ))}
          </ul>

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
      ) : null}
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
        <li className="jb-row flex flex-col gap-4 rounded-2xl border border-line-warm bg-sand-soft p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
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

/** Работа for the signed-in learner: paste a job link, and the jobs of the board ranked by fit (`?path=` keeps one path). */
async function JobsForYou({ supabase, userId, selectedPathId }: { supabase: SupabaseClient; userId: string; selectedPathId: string | null }) {
  const { c } = await getCareerT();
  const { paths, skillsByPath, levelsWithCv } = await loadCareerPaths(supabase, userId);
  const { data: openListings } = await supabase.from("listings").select("id, title, company, city, kind, skills").eq("status", "open")
    .or(`closes_at.is.null,closes_at.gte.${todayInSofia()}`).order("created_at", { ascending: false }).limit(300);
  const pathSkills = selectedPathId ? skillsByPath.get(selectedPathId) : undefined;
  const candidates = ((openListings ?? []) as CareerListingRow[]).filter(
    (l) => !pathSkills || (l.skills ?? []).some((s) => pathSkills.has(normalizeSkill(s))),
  );
  const suggestions = rankListings(candidates, levelsWithCv, 12);
  return (
    <section className="mt-10 space-y-6">
      <JobLinkForm labels={c.jobs} initialLink={null} initialText={null} />
      <ListingSuggestions
        items={suggestions}
        c={c}
        paths={paths.length > 1 ? paths.map((p) => ({ id: p.id, dream: p.dream })) : []}
        selectedPathId={selectedPathId}
      />
    </section>
  );
}
