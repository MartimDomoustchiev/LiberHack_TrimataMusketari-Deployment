import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  FileText,
  Play,
  Route,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { Avatar, btnLg, chip, textLink, type IconType } from "@/components/ui";
import { CompanyLogo, ListingTile } from "@/components/listing-ui";
import { Ambient, RiseWords } from "@/components/marketing-fx";
import { Tilt } from "@/components/marketing-tilt";
import { Odometer } from "@/components/odometer";
import { Reveal } from "@/components/reveal";
import { getT } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { homeStats } from "@/lib/listings-server";
import { CATEGORIES, LISTING_CARD_COLUMNS, TOP_CATEGORIES, type ListingCard } from "@/lib/listings";
import type { Dict } from "@/lib/i18n/dictionaries";

const FEATURE_ICONS: IconType[] = [Target, Route, FileText];

/** Position in the arrival order of a picture's parts (see .mk in styles/marketing.css); the order stops growing at the 8th part. */
const K = (k: number) => ({ "--k": Math.min(k, 7) }) as React.CSSProperties;

/** A hero tile: arrives on the stagger, then floats slowly, and tilts toward the cursor. */
function HeroCard({ i, float, className = "", children }: { i: number; float: "a" | "b"; className?: string; children: React.ReactNode }) {
  return (
    <div className={`rise ${className}`} style={{ "--i": i } as React.CSSProperties}>
      <div className={`mk-float-${float} h-full`}>
        <Tilt className="h-full rounded-2xl" max={8}>{children}</Tilt>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl bg-sand-soft px-4 py-6 text-center sm:py-8">
      <p className="font-heading text-4xl font-bold tabular-nums text-heading sm:text-5xl">
        {/* the digits roll up from 0; a number with a thousands separator keeps its plain text */}
        {value < 1000 ? <Odometer value={value} /> : value.toLocaleString("bg-BG")}
      </p>
      <span className="mt-2 block h-1 w-8 rounded-full bg-accent" aria-hidden="true" />
      <p className="mt-2 max-w-[13rem] text-xs leading-snug text-foreground sm:text-sm">{label}</p>
    </div>
  );
}

/** Hero tiles: small pictures of the product instead of stock photos. Decorative. */
function PathTile({ L }: { L: Dict["landing"] }) {
  return (
    <div aria-hidden="true" className="flex h-full flex-col justify-between rounded-2xl bg-lavender p-5">
      <p className="eyebrow text-lagoon-ink">{L.tilePathTitle}</p>
      <div>
        <p className="font-heading text-xl font-bold leading-tight text-heading sm:text-2xl">{L.tilePathStep}</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface">
          <div className="mk-fill h-full w-3/5 rounded-full bg-lagoon" />
        </div>
      </div>
      <div className="flex -space-x-2">
        {["Mila Petrova", "Nik Iliev", "Aya Todorova"].map((n) => (
          <span key={n} className="rounded-full ring-2 ring-lavender">
            <Avatar name={n} size={30} />
          </span>
        ))}
      </div>
    </div>
  );
}

function EndorseTile({ L }: { L: Dict["landing"] }) {
  return (
    <div aria-hidden="true" className="flex h-full flex-col justify-end rounded-2xl bg-linear-to-br from-[#dfbfa0] to-[#bc8c69] p-4">
      <div className="rounded-xl bg-surface p-3.5 shadow-lift">
        <div className="flex items-center gap-2.5">
          <Avatar name="Ivana Koleva" size={32} />
          <p className="text-sm font-bold leading-tight text-heading">{L.tileEndorse}</p>
          <BadgeCheck size={18} className="mk-badge ml-auto shrink-0 text-lagoon-ink" />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">{L.tileEndorseQuote}</p>
      </div>
    </div>
  );
}

function Bullet({ children }: { children: string }) {
  return (
    <li className="flex items-start gap-3 text-[0.95rem] text-foreground">
      <ArrowRight size={14} className="mt-1.5 shrink-0 text-muted" aria-hidden="true" />
      {children}
    </li>
  );
}

/** Right-hand pictures for the "how it works" rows. Decorative. */
function FeatureMock({ i, L }: { i: number; L: Dict["landing"] }) {
  const M = L.mock;
  if (i === 0)
    return (
      <div className="space-y-3">
        <p className="eyebrow mk text-heading">{M.matchLabel}</p>
        <div className="mk rounded-xl border border-line-warm bg-surface p-4" style={K(1)}>
          <div className="flex items-start gap-3">
            <CompanyLogo name="Pixel Studio" size={36} />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-heading">{M.matchRole}</p>
              <p className="text-sm text-muted">{M.matchCompany}</p>
            </div>
            <span className="shrink-0 rounded-full bg-success-soft px-2.5 py-1 text-xs font-bold text-success">{M.matchPct}</span>
          </div>
          <p className="mt-3 text-sm text-foreground">{M.matchMeta}</p>
        </div>
        <p className="mk flex items-center gap-2 rounded-xl border border-line-cool bg-lavender px-4 py-3 text-sm text-lagoon-ink" style={K(2)}>
          <Sparkles size={15} /> {M.coverLabel}
        </p>
      </div>
    );
  if (i === 1)
    return (
      <div className="space-y-4">
        <p className="eyebrow mk text-heading">{M.pathLabel}</p>
        <div className="flex flex-wrap gap-2">
          {M.pathSkills.map((s, k) => (
            <span key={s} className="mk inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-sm text-heading" style={K(k + 1)}>
              {k < 3 ? (
                <span className="mk-tick flex size-4 items-center justify-center rounded bg-success text-white" style={K(k)}><Check size={11} strokeWidth={3.5} /></span>
              ) : (
                <span className="size-4 rounded border border-border" />
              )}
              {s}
            </span>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {[[M.pathStep1, M.pathStep1Meta], [M.pathStep2, M.pathStep2Meta]].map(([a, b], k) => (
            <div key={a} className="mk flex items-center gap-3 rounded-xl border border-line-warm bg-surface p-3" style={K(M.pathSkills.length + 1 + k)}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-flame-soft text-accent"><Play size={14} fill="currentColor" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-heading">{a}</span>
                <span className="block font-mono text-xs text-muted">{b}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  return (
    <div className="space-y-3">
      <p className="eyebrow mk text-heading">{M.logLabel}</p>
      {[M.logItem1, M.logItem2].map((x, k) => (
        <div key={x} className="mk flex items-center gap-3 rounded-xl border border-line-warm bg-surface p-3.5" style={K(k + 1)}>
          <span className="mk-tick flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-white" style={K(k)}><Check size={14} strokeWidth={3} /></span>
          <span className="text-sm font-semibold text-heading">{x}</span>
          {k === 0 && <BadgeCheck size={18} className="ml-auto shrink-0 text-lagoon-ink" />}
        </div>
      ))}
      <p className="mk flex items-center gap-2 text-sm font-semibold text-lagoon-ink" style={K(3)}>
        <BadgeCheck size={16} /> {M.endorsed}
      </p>
    </div>
  );
}

export default async function Home() {
  const { t } = await getT();
  const L = t.landing;
  const J = t.jobs;
  const supabase = await createClient();
  const [stats, { data: latest }] = await Promise.all([
    homeStats(),
    supabase.from("listings").select(LISTING_CARD_COLUMNS).eq("status", "open").order("created_at", { ascending: false }).limit(12).returns<ListingCard[]>(),
  ]);
  const listings = latest ?? [];

  // two real numbers: listings once there are some, otherwise people and companies
  const statCards =
    stats.open && stats.open > 0
      ? [
          // internships and jobs are counted apart, like the two tabs on the board, so the numbers match what people click into
          stats.internships && stats.internships > 0 ? { value: stats.internships, label: L.statInternships } : { value: stats.open, label: L.statOpen },
          stats.jobs && stats.jobs > 0 && stats.jobs !== stats.open
            ? { value: stats.jobs, label: L.statJobs }
            : stats.paid && stats.paid > 0 && stats.paid !== stats.open
              ? { value: stats.paid, label: L.statPaid }
              : { value: stats.companies, label: L.statCompanies },
        ]
      : [
          { value: stats.people, label: L.statPeople },
          { value: stats.companies, label: L.statCompanies },
        ];

  return (
    <div>
      {/* hero */}
      <section className="relative isolate grid items-center gap-10 pb-12 pt-2 sm:pt-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pb-20 lg:pt-14">
        <Ambient />
        <div className="min-w-0">
          <h1 className="text-[clamp(2.4rem,9vw,4.25rem)] font-bold leading-[1.04] tracking-tight">
            <RiseWords text={L.h1a} />{" "}
            <span className="text-accent-text"><RiseWords text={L.h1highlight} from={L.h1a.split(" ").filter(Boolean).length} underline /></span>{" "}
            <RiseWords text={L.h1b} from={L.h1a.split(" ").filter(Boolean).length + L.h1highlight.split(" ").filter(Boolean).length} />
          </h1>
          <p className="rise mt-5 max-w-xl text-lg leading-relaxed text-foreground sm:text-xl" style={{ "--i": 6 } as React.CSSProperties}>{L.sub}</p>
          <div className="rise mt-8 flex flex-wrap items-center gap-x-8 gap-y-4" style={{ "--i": 8 } as React.CSSProperties}>
            <Link href="/internships" className={`${btnLg} mk-cta`}>
              {L.ctaStart} <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link href="#how" className={`${textLink} gap-2 text-lg font-bold text-heading hover:text-brand`}>
              {L.ctaHow} <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <div className="space-y-3 sm:space-y-4">
            <HeroCard i={3} float="a" className="h-48 sm:h-60"><PathTile L={L} /></HeroCard>
            <HeroCard i={5} float="b"><Stat {...statCards[1]} /></HeroCard>
          </div>
          <div className="space-y-3 pt-10 sm:space-y-4 sm:pt-16">
            <HeroCard i={4} float="b"><Stat {...statCards[0]} /></HeroCard>
            <HeroCard i={6} float="a" className="h-48 sm:h-60"><EndorseTile L={L} /></HeroCard>
          </div>
        </div>
      </section>

      {/* latest listings */}
      <section aria-labelledby="latest" className="pb-16 sm:pb-24">
        <Reveal className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="latest" className="text-3xl font-bold sm:text-5xl">
            {L.postedTitleA} <span className="text-accent-text">{L.postedTitleB}</span>
          </h2>
          <Link href="/internships" className={`${textLink} gap-1.5 font-bold text-brand hover:underline`}>
            {L.browseAll} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Reveal>
        <Reveal delay={1}>
        <nav aria-label={L.browseByField} className="mt-6 flex gap-2 pb-1 max-sm:scroll-row max-sm:-mx-4 max-sm:scroll-px-4 max-sm:px-4 max-sm:pt-1 sm:flex-wrap">
          <Link href="/internships" prefetch={false} className={chip(true)}>{L.all}</Link>
          {TOP_CATEGORIES.map((c) => (
            <Link key={c} href={`/internships?category=${c}`} prefetch={false} className={chip()}>
              {J.categories[c]}
            </Link>
          ))}
        </nav>
        </Reveal>
        {listings.length > 0 ? (
          <ul className="mt-6 gap-4 max-lg:scroll-row max-lg:-mx-4 max-lg:flex max-lg:scroll-px-4 max-lg:px-4 max-lg:pb-2 sm:max-lg:-mx-6 sm:max-lg:scroll-px-6 sm:max-lg:px-6 lg:grid lg:grid-cols-3 xl:grid-cols-4">
            {listings.map((l, i) => (
              <Reveal as="li" key={l.id} delay={i % 4} className="flex max-lg:shrink-0 lg:min-w-0">
                <ListingTile l={l} t={t} />
              </Reveal>
            ))}
          </ul>
        ) : (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-border bg-surface p-6">
            <p className="text-muted">{L.noListings}</p>
            <Link href="/employers" className={`${textLink} font-bold text-brand hover:underline`}>{L.employersCta} →</Link>
          </div>
        )}
      </section>

      {/* how it works */}
      <section id="how" aria-labelledby="how-title" className="scroll-mt-24 pb-16 sm:pb-24">
        <Reveal>
          <p className="eyebrow text-muted">{L.howEyebrow}</p>
          <h2 id="how-title" className="mt-3 max-w-xl text-4xl font-bold leading-[1.08] sm:text-5xl">
            {L.howTitleA} <span className="text-accent-text">{L.howTitleB}</span>
          </h2>
        </Reveal>
        <Reveal delay={1}>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-foreground">{L.howSub}</p>
        </Reveal>

        <div className="mt-10 space-y-6 sm:mt-14 sm:space-y-8">
          {L.features.map((f, i) => {
            const Icon = FEATURE_ICONS[i];
            const tinted = i % 2 === 0 ? "bg-sand-soft" : "bg-lavender";
            return (
              <Reveal as="article" key={f.title} className="grid overflow-hidden rounded-2xl border border-border bg-surface lg:grid-cols-2">
                <div className={`p-6 sm:p-10 ${i % 2 === 1 ? "lg:order-2" : ""}`}>
                  <h3 className="flex items-center gap-3 text-2xl font-bold sm:text-3xl">
                    <Icon size={26} className="shrink-0 text-accent" aria-hidden="true" />
                    {f.title}
                  </h3>
                  <p className="mt-3 text-lg leading-relaxed text-foreground">{f.sub}</p>
                  <ul className="mt-6 space-y-3">
                    {f.points.map((p) => (
                      <Bullet key={p}>{p}</Bullet>
                    ))}
                  </ul>
                </div>
                <div aria-hidden="true" className={`flex items-center border-t border-border p-6 sm:p-10 lg:border-t-0 ${i % 2 === 1 ? "lg:border-r" : "lg:border-l"} ${tinted}`}>
                  <div className="w-full"><Tilt max={4} glare={false} className="rounded-xl"><FeatureMock i={i} L={L} /></Tilt></div>
                </div>
              </Reveal>
            );
          })}
        </div>

        <Reveal className="mt-8 flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <ShieldCheck size={28} className="shrink-0 text-lagoon-ink" aria-hidden="true" />
          <div className="min-w-0 flex-[1_1_18rem]">
            <p className="font-heading text-xl font-bold text-heading">{L.employersTitle}</p>
            <p className="text-foreground">{L.employersText} {L.safety}</p>
          </div>
          <Link href="/employers" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-5 font-bold text-heading hover:border-heading/40">
            {L.employersCta} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Reveal>
      </section>

      {/* browse by field */}
      <section className="bleed border-y border-border bg-surface">
        <Reveal className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-6 sm:px-6">
          <p className="eyebrow mr-3 text-heading">{L.browseByField}</p>
          {CATEGORIES.slice(0, 6).map((c) => (
            <Link key={c} href={`/internships?category=${c}`} prefetch={false} className={chip()}>
              {J.categories[c]}
            </Link>
          ))}
          <Link href="/internships" className={`${textLink} text-sm font-bold text-heading hover:text-brand`}>{L.allFields} →</Link>
        </Reveal>
      </section>

      {/* closing band */}
      <section className="bleed relative isolate -mb-12 overflow-hidden bg-ink-band sm:-mb-16">
        <Ambient variant="band" />
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.3fr_1fr]">
          <Reveal>
            <h2 className="max-w-xl text-4xl font-bold leading-[1.08] text-white sm:text-5xl">{L.bandTitle}</h2>
            <p className="mt-4 max-w-xl text-lg text-[#f6ece1]">{L.bandText}</p>
          </Reveal>
          <Reveal delay={2} className="text-center">
            <Link href="/signup" className={`${btnLg} mk-cta w-full`}>
              {L.bandCta} <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <p className="mt-3 text-sm text-[#f6ece1]">{L.bandNote}</p>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
