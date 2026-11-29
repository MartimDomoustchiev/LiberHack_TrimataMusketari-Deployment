import Link from "next/link";
import { Fragment } from "react";
import { ArrowRight } from "lucide-react";
import { ClearNotice } from "@/components/clear-notice";
import { ListingRow } from "@/components/listing-ui";
import { OtherSitesSection } from "@/components/career/other-sites-section";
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
  type BoardFilters,
  type ListingCard,
} from "@/lib/listings";
import { todayInSofia } from "@/lib/dates";
import "@/styles/jobs.css";

// Paste-a-link reads a job post on this page: the action may take up to about two minutes.
export const maxDuration = 150;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.boardTitle, description: t.jobs.promoBody };
}

export default async function InternshipsPage({ searchParams }: PageProps<"/internships">) {
  const [sp, { t }, { supabase, profile }] = await Promise.all([searchParams, getT(), getOptionalUser()]);
  const J = t.jobs;
  // Browse both kinds by default. Keep explicit job links and the existing board filters.
  const kind = Array.isArray(sp.kind) ? sp.kind[0] : sp.kind;
  const f: BoardFilters = { ...parseFilters(sp), category: "", city: "", kind: kind === "job" || kind === "internship" ? kind : undefined };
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
  const learner = profile && profile.role !== "employer" && isV3Enabled() ? profile : null;
  const ownBoard = (
    <>
      {error && isMissingTable(error) && (
        <p className="mt-10 rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-muted">{J.notReady}</p>
      )}
      {listings.length > 0 && (
        <section aria-labelledby="results" className="mt-10">
          <h2 id="results" className="text-2xl font-bold sm:text-3xl">
            {f.kind ? J.recent[f.kind] : J.boardRecent}{" "}
            <span className="text-sm font-normal text-muted">{J.outOf(total)}</span>
          </h2>

          <ul className="stagger mt-5 space-y-3">
            {listings.map((l, i) => <Fragment key={l.id}>
              <ListingRow l={l} t={t} match={mySkills && l.skills.length ? skillMatch(l.skills, mySkills).pct : null} />
              {!profile && i === 2 && <SignupPromo t={t} />}
            </Fragment>)}
            {!profile && listings.length < 3 && <SignupPromo t={t} />}
          </ul>

          {pages > 1 && (
            <nav aria-label={J.pageOf(f.page, pages)} className="mt-8 flex flex-wrap items-center justify-center gap-3">
              {f.page > 1 && (
                <Link href={boardHref(f, { page: f.page - 1 }, true)} prefetch={false} className={chip()} rel="prev">← {J.prev}</Link>
              )}
              <span className="text-sm text-muted">{J.pageOf(f.page, pages)}</span>
              {f.page < pages && (
                <Link href={boardHref(f, { page: f.page + 1 }, true)} prefetch={false} className={chip()} rel="next">{J.next} →</Link>
              )}
            </nav>
          )}
        </section>
      )}
      {!profile && listings.length === 0 && <ul className="stagger mt-10"><SignupPromo t={t} /></ul>}
    </>
  );

  return (
    <div className="mx-auto min-w-0 max-w-5xl [&_h3]:wrap-anywhere">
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
        <h1 className="mt-1 text-4xl font-bold sm:text-5xl">{J.boardTitle}</h1>
        <p className="mt-3 text-foreground">{J.boardCounts(total, fresh.count ?? 0)}</p>
      </header>

      {learner ? (
        <>
          <OtherSitesSection supabase={supabase} userId={learner.id}>{ownBoard}</OtherSitesSection>
          <JobsForYou supabase={supabase} userId={learner.id} selectedPathId={typeof sp.path === "string" ? sp.path : null} />
        </>
      ) : ownBoard}
      {profile && <PositionsSection userId={profile.id} variant="internships" />}
    </div>
  );
}

function SignupPromo({ t }: { t: Awaited<ReturnType<typeof getT>>["t"] }) {
  return (
    <li className="jb-row flex flex-col gap-4 rounded-2xl border border-line-warm bg-sand-soft p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
      <div>
        <p className="font-heading text-2xl font-bold text-heading sm:text-3xl">{t.jobs.promoTitle}</p>
        <p className="mt-1 text-foreground">{t.jobs.promoBody}</p>
      </div>
      <Link href="/signup" className={`${btnLg} shrink-0`}>
        {t.jobs.promoCta} <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </li>
  );
}

/** Jobs on our board ranked by fit (`?path=` keeps one path). */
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
    <section className="mt-10 space-y-6 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:wrap-anywhere">
      <ListingSuggestions
        items={suggestions}
        c={c}
        paths={paths.length > 1 ? paths.map((p) => ({ id: p.id, dream: p.dream })) : []}
        selectedPathId={selectedPathId}
      />
    </section>
  );
}
