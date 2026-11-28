import Link from "next/link";
import { ArrowRight, Award, BriefcaseBusiness, ClipboardList, Clock, Eye, EyeOff, FileText, MessageCircle, Plus, Route, Search, Star, Target, Telescope, User, UserPlus, Users } from "lucide-react";
import { ListingRow } from "@/components/listing-ui";
import { LISTING_CARD_COLUMNS, skillMatch, type ListingCard } from "@/lib/listings";
import { todayInSofia } from "@/lib/dates";
import { requireOnboarded } from "@/lib/session";
import { Avatar, Card, IconTile, ProgressRing, StatTile, Tag, btn, input, textLink, type Tone } from "@/components/ui";
import { needsVerification, type Achievement, type PathStep, type Profile } from "@/lib/types";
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

  const [{ data: path }, { data: achievements }, { count: received }] = await Promise.all([
    supabase.from("paths").select("id, dream").eq("user_id", user.id).maybeSingle(),
    supabase.from("achievements").select("*").eq("user_id", user.id).order("achieved_on", { ascending: false }).returns<Achievement[]>(),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("recipient_id", user.id),
  ]);
  const { data: steps } = path
    ? await supabase.from("path_steps").select("*").eq("path_id", path.id).order("position").returns<PathStep[]>()
    : { data: null };
  const ids = (achievements ?? []).map((a) => a.id);
  const { count: endorsements } = ids.length
    ? await supabase.from("endorsements").select("id", { count: "exact", head: true }).in("achievement_id", ids)
    : { count: 0 };

  const [{ count: requests }, { data: openRoles }, { data: appliedRows, count: myApplications }] = await Promise.all([
    supabase.from("connections").select("id", { count: "exact", head: true }).eq("addressee_id", user.id).eq("status", "pending"),
    profile.role === "youth"
      ? supabase
          .from("listings")
          .select(LISTING_CARD_COLUMNS)
          .eq("status", "open")
          .or(`closes_at.is.null,closes_at.gte.${todayInSofia()}`)
          .order("created_at", { ascending: false })
          .limit(40)
          .returns<ListingCard[]>()
      : Promise.resolve({ data: [] as ListingCard[] }),
    supabase.from("applications").select("listing_id", { count: "exact" }).eq("applicant_id", user.id),
  ]);
  // best matches first, then the newest; roles already applied to are in the tracker instead
  const appliedTo = new Set((appliedRows ?? []).map((a) => a.listing_id as string));
  const forYou = (openRoles ?? [])
    .filter((l) => !appliedTo.has(l.id))
    .map((l) => ({ l, pct: l.skills.length ? skillMatch(l.skills, profile.skills).pct : 0 }))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 3);

  const done = steps?.filter((s) => s.done).length ?? 0;
  const total = steps?.length ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const next = steps?.find((s) => !s.done);
  const recent = (achievements ?? []).slice(0, 3);

  return (
    <div className="space-y-6">
      <Hello name={profile.full_name} title={d.hi(firstName)} subtitle={profile.headline || d.keepGoing} />

      {needsVerification(profile) && <PendingVerification profile={profile} t={t} />}

      {(requests ?? 0) > 0 && (
        <Link
          href="/network"
          className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-lagoon/40 bg-lagoon-soft p-4 transition hover:shadow-lift"
        >
          <IconTile icon={UserPlus} tone="lagoon" />
          <div className="min-w-0 flex-[1_1_14rem]">
            <p className="font-bold text-heading">{t.network.dashTitle(requests ?? 0)}</p>
            <p className="text-sm text-muted">{t.network.dashBody}</p>
          </div>
          <ArrowRight size={18} className="text-lagoon-ink" aria-hidden="true" />
        </Link>
      )}

      {!profile.is_discoverable && (
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed border-accent-2 bg-peach-soft p-4">
          <IconTile icon={EyeOff} tone="peach" />
          <div className="min-w-0 flex-[1_1_14rem]">
            <p className="font-bold text-heading">{d.hiddenTitle}</p>
            <p className="text-sm text-muted">{d.hiddenBody}</p>
          </div>
          <Link href="/settings" className={btn}>
            <Eye size={16} aria-hidden="true" /> {d.makeVisible}
          </Link>
        </div>
      )}

      {profile.role === "youth" && (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="relative overflow-hidden rounded-2xl bg-ink-band p-6 text-white shadow-lift">
            <span className="absolute -right-12 -top-12 h-52 w-52 rounded-full bg-[#ec7000]/35 blur-3xl" aria-hidden="true" />
            <span className="absolute -bottom-14 right-24 h-40 w-40 rounded-full bg-[#6d55f0]/30 blur-3xl" aria-hidden="true" />
            <div className="relative flex items-center gap-4">
              <ProgressRing pct={pct} size={76} label={t.progress.ring(pct)} />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#ffb36b]">{d.yourDream}</p>
                <p className="font-heading text-2xl font-bold text-white sm:text-3xl">{path?.dream ?? d.notSet}</p>
                <p className="text-sm text-[#dcd8ea]">{d.stepsDone(done, total)}</p>
              </div>
            </div>
            {next ? (
              <div className="relative mt-6 rounded-2xl bg-white/10 p-4 backdrop-blur">
                <p className="text-xs font-bold uppercase tracking-wider text-[#ffb36b]">{d.nextStep}</p>
                <p className="mt-1 font-heading text-xl font-bold text-white">{next.title}</p>
                {next.description && <p className="mt-1 text-sm text-[#dcd8ea]">{next.description}</p>}
                <Link
                  href={`/log?step=${next.id}`}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#ec7000] px-5 py-2.5 text-sm font-bold text-[#1a1206] transition hover:brightness-105"
                >
                  <Plus size={16} aria-hidden="true" /> {d.logForStep}
                </Link>
              </div>
            ) : (
              <p className="relative mt-6 rounded-2xl bg-white/10 p-4 text-sm">{total ? d.allDone : d.createPathHint}</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <StatTile icon={Award} tone="lagoon" value={achievements?.length ?? 0} label={d.stat.achievements} href="/log" />
            <StatTile icon={Star} tone="sun" value={endorsements ?? 0} label={d.stat.endorsements} href={`/profile/${user.id}`} />
            <StatTile icon={MessageCircle} tone="peach" value={received ?? 0} label={d.stat.messages} href="/messages" />
            <StatTile icon={Route} tone="flame" value={`${done}/${total}`} label={d.stat.pathSteps} href="/path" />
          </div>
        </div>
      )}

      {profile.role === "experienced" && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatTile icon={Award} tone="lagoon" value={achievements?.length ?? 0} label={d.stat.achievements} href="/log" />
          <StatTile icon={Star} tone="sun" value={endorsements ?? 0} label={d.stat.endorsementsReceived} href={`/profile/${user.id}`} />
          <StatTile icon={MessageCircle} tone="peach" value={received ?? 0} label={d.stat.messages} href="/messages" />
        </div>
      )}

      {profile.role === "youth" && (
        <Card>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold sm:text-xl">{t.jobs.dashTitle}</h2>
              <p className="text-sm text-muted">{t.jobs.dashSub}</p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold">
              <Link href="/applications" className={`${textLink} text-heading hover:text-brand`}>{t.jobs.dashApplications} ({myApplications ?? 0})</Link>
              <Link href="/internships" className={`${textLink} gap-1 text-brand hover:underline`}>
                {t.common.seeAll} <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
          {forYou.length > 0 ? (
            <ul className="space-y-3">
              {forYou.map(({ l, pct }) => <ListingRow key={l.id} l={l} t={t} match={l.skills.length ? pct : null} />)}
            </ul>
          ) : (
            <p className="text-sm text-muted">{t.jobs.dashEmpty}</p>
          )}
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <QuickAction href="/log" icon={Plus} tone="flame" text={d.quick.log} />
        <QuickAction href="/cv" icon={FileText} tone="lagoon" text={d.quick.cv} />
        {profile.role === "experienced" ? (
          <QuickAction href="/discover" icon={Telescope} tone="sun" text={d.quick.youth} />
        ) : (
          <QuickAction href="/path" icon={Target} tone="sun" text={d.quick.path} />
        )}
        <QuickAction href={`/profile/${user.id}`} icon={User} tone="peach" text={d.quick.profile} />
      </div>

      <Card>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold sm:text-xl">{d.recent}</h2>
          <Link href="/log" className={`${textLink} shrink-0 gap-1 whitespace-nowrap text-sm font-bold text-brand hover:underline`}>
            {t.common.seeAll} <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {recent.length > 0 ? (
          <ul className="space-y-3">
            {recent.map((a, i) => (
              <li key={a.id} className="flex items-start gap-3 rounded-xl bg-surface-2 p-3">
                <IconTile icon={Award} tone={(["lagoon", "flame", "sun"] as Tone[])[i % 3]} size="sm" />
                <div className="min-w-0">
                  <p className="font-bold text-heading">{a.title}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {a.skills.slice(0, 4).map((s) => (
                      <Tag key={s}>{s}</Tag>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{d.nothing}</p>
        )}
      </Card>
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

function QuickAction({ href, icon, tone, text }: { href: string; icon: typeof Plus; tone: Tone; text: [string, string] }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card transition hover:border-heading/30 hover:shadow-lift">
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-heading">{text[0]}</p>
        <p className="text-xs text-muted">{text[1]}</p>
      </div>
      <ArrowRight size={18} className="text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden="true" />
    </Link>
  );
}
