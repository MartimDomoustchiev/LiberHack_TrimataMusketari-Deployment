import Link from "next/link";
import { ArrowRight, BookOpen, BriefcaseBusiness, ClipboardList, Clock, Flame, MessageCircle, Route, Search, Users, Zap } from "lucide-react";
import { ListingRow } from "@/components/listing-ui";
import { LISTING_CARD_COLUMNS, skillMatch, type ListingCard } from "@/lib/listings";
import { todayInSofia } from "@/lib/dates";
import { requireOnboarded } from "@/lib/session";
import { Avatar, Card, IconTile, StatTile, btn, btnLg, input, textLink } from "@/components/ui";
import { DailyQuests, GameMetric } from "@/components/learn/game-progress";
import { ContinueLink } from "@/components/learn/path/path-progress";
import { isV3Enabled } from "@/lib/contracts/flags";
import { loadGamePath, loadGameProgress } from "@/lib/learn/game-data";
import { DAILY_XP_GOAL } from "@/lib/learn/game-progress";
import { needsVerification, type Profile } from "@/lib/types";
import { loadPathGameView } from "../path/path-data";
import { getT } from "@/lib/i18n/server";
import type { Dict } from "@/lib/i18n/dictionaries";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.home };
}

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireOnboarded();
  const { t } = await getT();
  const d = t.dashboard;
  const firstName = profile.full_name.split(" ")[0] || "";

  if (profile.role === "employer") {
    const [{ count: candidates }, { count: received }, { data: myListings }] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_discoverable", true).in("role", ["youth", "experienced"]),
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("recipient_id", user.id),
      supabase.from("listings").select("status, closes_at, applications(status)").eq("employer_id", user.id),
    ]);
    const today = todayInSofia();
    const liveListings = (myListings ?? []).filter((l) => l.status === "open" && (!l.closes_at || (l.closes_at as string) >= today)).length;
    const newApplicants = (myListings ?? []).flatMap((l) => (l.applications as { status: string }[] | null) ?? []).filter((a) => a.status === "applied").length;
    return (
      <div className="space-y-6">
        <Hello name={profile.full_name} title={d.hi(firstName)} subtitle={profile.company_name || profile.headline} />
        {needsVerification(profile) && <PendingVerification profile={profile} t={t} />}
        <div className="relative overflow-hidden rounded-2xl bg-ink-band p-6 sm:p-8">
          <span className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-[#ec7000]/35 blur-3xl" aria-hidden="true" />
          <span className="absolute -bottom-16 left-10 h-48 w-48 rounded-full bg-[#6d55f0]/35 blur-3xl" aria-hidden="true" />
          <h2 className="relative text-2xl font-bold text-white sm:text-3xl">{d.employerTitle}</h2>
          <p className="relative mt-1 text-[#dcd8ea]">{d.employerSub}</p>
          <form action="/discover" className="relative mt-5 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="dq" className="sr-only">{d.employerTitle}</label>
            <input id="dq" name="q" placeholder={d.employerPh} className={`${input} bg-white text-[#2e2a40]`} />
            <button className="inline-flex items-center justify-center gap-2 rounded-full bg-brand px-6 py-2.5 font-bold text-brand-fg transition hover:brightness-110">
              <Search size={18} aria-hidden="true" /> {t.common.search}
            </button>
          </form>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile icon={ClipboardList} tone="flame" value={liveListings} label={t.jobs.dashListings} href="/listings" />
          <StatTile icon={BriefcaseBusiness} tone="sun" value={newApplicants} label={t.jobs.dashApplicants} href="/listings" />
          <StatTile icon={Users} tone="lagoon" value={candidates ?? 0} label={d.stat.candidates} href="/discover" />
          <StatTile icon={MessageCircle} tone="peach" value={received ?? 0} label={d.stat.replies} href="/messages" />
        </div>
      </div>
    );
  }

  const v3Enabled = isV3Enabled();
  const path = loadGamePath(supabase, user.id);
  const pathGame = path.then((row) => v3Enabled && row ? loadPathGameView(supabase, user.id, row.id) : null);
  const [progress, game, careerPath, { data: openRoles }, { data: appliedRows }] = await Promise.all([
    path.then((row) => loadGameProgress(supabase, user.id, row?.id,
      v3Enabled ? pathGame.then((result) => result?.attempts ?? []) : undefined)),
    pathGame,
    path,
    supabase.from("listings").select(LISTING_CARD_COLUMNS).eq("status", "open")
      .or(`closes_at.is.null,closes_at.gte.${todayInSofia()}`)
      .order("created_at", { ascending: false }).limit(40).returns<ListingCard[]>(),
    supabase.from("applications").select("listing_id").eq("applicant_id", user.id),
  ]);
  const appliedTo = new Set((appliedRows ?? []).map((a) => a.listing_id as string));
  const forYou = (openRoles ?? [])
    .filter((l) => !appliedTo.has(l.id))
    .map((l) => ({ l, pct: l.skills.length ? skillMatch(l.skills, profile.skills).pct : 0 }))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 3);
  const next = game?.view.nextLesson;
  const copy = t.learnGame;
  const pathCopy = t.learn.path;

  return (
    <div className="space-y-6">
      <Card className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold wrap-anywhere text-heading sm:text-3xl">
              {next?.title ?? (v3Enabled && !game ? pathCopy.hub.emptyTitle : t.nav.learnTab)}
            </h1>
            {next && <p className="mt-1 text-sm wrap-anywhere text-muted">{next.chapterTitle}</p>}
            {game && !next && <p className="mt-1 text-sm text-muted">{pathCopy.hub.noNextLesson}</p>}
            {v3Enabled && !game && <p className="mt-1 text-sm text-muted">{pathCopy.hub.emptyBody}</p>}
            {!v3Enabled && profile.role === "youth" && !careerPath && <p className="mt-1 text-sm text-muted">{d.createPathHint}</p>}
          </div>
          {next ? (
            <ContinueLink lessonId={next.id} label={pathCopy.continue} />
          ) : v3Enabled ? (
            <Link href={game ? "/learn" : "/path#create-learning-path"} className={btnLg}>
              <BookOpen size={18} aria-hidden="true" /> {game ? t.nav.learnTab : pathCopy.create.title}
            </Link>
          ) : profile.role === "youth" && (
            <Link href="/path" className={btn}>
              <Route size={17} aria-hidden="true" /> {t.nav.path}
            </Link>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-4 rounded-xl bg-brand-soft p-3 sm:p-4">
          <GameMetric icon={Zap} label={copy.dailyGoal} value={copy.dailyXp(Math.min(progress.dailyXp, DAILY_XP_GOAL), DAILY_XP_GOAL)} color="text-sun-ink" />
          <GameMetric icon={Flame} label={copy.streak} value={copy.days(progress.streak)} color="text-flame-ink" />
        </dl>
        <DailyQuests quests={progress.quests} copy={copy} />
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold sm:text-xl">{t.jobs.dashTitle}</h2>
            <p className="text-sm text-muted">{t.jobs.dashSub}</p>
          </div>
          <Link href="/internships" className={`${textLink} gap-1 text-sm font-bold text-brand hover:underline`}>
            {t.common.seeAll} <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {forYou.length > 0 ? (
          <ul className="space-y-3">
            {forYou.map(({ l, pct }) => <ListingRow key={l.id} l={l} t={t} match={l.skills.length ? pct : null} />)}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t.jobs.dashEmpty}</p>
        )}
      </Card>

      {needsVerification(profile) && <PendingVerification profile={profile} t={t} />}
    </div>
  );
}

function PendingVerification({ profile, t }: { profile: Profile; t: Dict }) {
  const d = t.dashboard;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed border-sand bg-sun-soft p-4">
      <IconTile icon={Clock} tone="sun" />
      <div className="min-w-0 flex-[1_1_14rem]">
        <p className="font-bold text-heading">{d.pendingTitle}</p>
        <p className="text-sm text-muted">{profile.role === "employer" ? d.pendingEmployer : d.pendingExperienced}</p>
        {!profile.verification_note && <p className="mt-1 text-xs font-semibold text-sun-ink">{d.pendingNoteMissing}</p>}
      </div>
      {!profile.verification_note && (
        <Link href="/settings" className={btn}>
          {t.common.settings}
        </Link>
      )}
    </div>
  );
}

function Hello({ name, title, subtitle }: { name: string; title: string; subtitle?: string }) {
  return (
    <div className="flex items-center gap-4">
      <Avatar name={name || "Me"} size={56} />
      <div>
        <h1 className="text-2xl font-bold leading-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="text-muted">{subtitle}</p>}
      </div>
    </div>
  );
}
