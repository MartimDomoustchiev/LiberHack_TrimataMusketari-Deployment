import Link from "next/link";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Briefcase,
  Building,
  Check,
  Crown,
  FileText,
  GraduationCap,
  HeartHandshake,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  WandSparkles,
} from "lucide-react";
import { Avatar, IconTile, Tag, btn, btnGhost, type IconType, type Tone } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import type { Dict } from "@/lib/i18n/dictionaries";

const STEP_ICONS: { icon: IconType; tone: Tone }[] = [
  { icon: Target, tone: "flame" },
  { icon: Award, tone: "lagoon" },
  { icon: FileText, tone: "sun" },
  { icon: Search, tone: "peach" },
];

const ROLE_META: { icon: IconType; tone: Tone; role: string }[] = [
  { icon: GraduationCap, tone: "flame", role: "youth" },
  { icon: Briefcase, tone: "lagoon", role: "experienced" },
  { icon: Building, tone: "sun", role: "employer" },
];

const PREVIEW_STATES = ["done", "done", "done", "next", "todo"] as const;

function HeroPreview({ t }: { t: Dict }) {
  const pv = t.landing.preview;
  return (
    <div aria-hidden="true" className="mx-auto w-full min-w-0 max-w-md overflow-hidden rounded-3xl border border-border bg-surface shadow-lift md:col-start-2 md:row-span-2 md:row-start-1">
      <div className="relative isolate overflow-hidden bg-[#264653] p-5 text-white sm:p-6">
        <div className="pointer-events-none absolute -right-6 -top-12 -z-10 size-40 rounded-full border-[20px] border-white/5" />
        <div className="pointer-events-none absolute -right-14 -top-4 -z-10 size-36 rounded-full border-[20px] border-[#e9c46a]/10" />
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#e9c46a]">
          <Target size={16} /> {pv.myPath}
        </p>
        <div className="mt-2 flex items-baseline justify-between gap-3">
          <p className="font-heading text-2xl font-bold leading-tight">{pv.dream}</p>
          <span className="shrink-0 text-sm font-bold tabular-nums text-white">60%</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div className="h-full w-3/5 rounded-full bg-linear-to-r from-[#f4a261] to-[#e9c46a]" />
        </div>
      </div>

      <ol className="space-y-3 p-5 text-sm sm:px-6">
        {pv.steps.map((title, i) => {
          const state = PREVIEW_STATES[i];
          return (
            <li key={title} className="flex items-center gap-2.5">
              <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                state === "done" ? "bg-lagoon-soft text-lagoon-ink" :
                state === "next" ? "bg-brand text-brand-fg" : "border border-border text-muted"
              }`}>
                {state === "done" ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className={state === "next" ? "font-bold text-heading" : "text-muted"}>{title}</span>
              {state === "next" && <span className="ml-auto shrink-0 rounded-full bg-flame-soft px-2 py-1 text-[10px] font-bold text-flame-ink">{pv.next}</span>}
            </li>
          );
        })}
      </ol>

      <div className="border-t border-border bg-surface-2 px-5 py-4 sm:px-6">
        <div className="flex items-start gap-2.5">
          <Avatar name="Ivana Koleva" size={34} />
          <div className="min-w-0">
            <p className="text-sm font-bold text-heading">{pv.endorsed}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">{pv.quote}</p>
          </div>
          <BadgeCheck className="ml-auto shrink-0 text-lagoon-ink" size={18} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-full bg-sun-soft px-2.5 py-1 text-sun-ink">{pv.match}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-lagoon-soft px-2.5 py-1 text-lagoon-ink">
            <WandSparkles size={13} /> {pv.cvReady}
          </span>
        </div>
      </div>
    </div>
  );
}

export default async function Home() {
  const { t } = await getT();
  const L = t.landing;
  return (
    <div className="space-y-14 sm:space-y-20 lg:space-y-24">
      <section className="relative isolate -mt-8 pt-8 sm:pt-12 lg:pt-16">
        <div
          className="bg-mesh pointer-events-none absolute inset-y-0 left-1/2 -z-10 w-screen -translate-x-1/2 opacity-50 [mask-image:linear-gradient(to_bottom,black_50%,transparent)]"
          aria-hidden="true"
        />
        <div className="grid items-center gap-y-6 md:grid-cols-[1.1fr_1fr] md:gap-x-10">
          <div className="min-w-0 md:self-end">
            <p className="flex items-center gap-2 text-sm font-bold text-flame-ink">
              <Sparkles size={16} aria-hidden="true" />
              {L.badge}
            </p>
            <h1 className="mt-3 text-[clamp(2rem,10.5vw,3.5rem)] font-bold leading-[1.06] tracking-tight sm:text-6xl md:text-[clamp(2.5rem,5.3vw,3.75rem)]">
              {L.h1a} <span className="text-brand">{L.h1highlight}</span>{" "}
              <span className="block">{L.h1b}</span>
            </h1>
            <p className="mt-4 max-w-xl leading-relaxed text-muted sm:text-lg">
              {L.sub}
            </p>
            <div className="mt-5 grid grid-cols-[1.15fr_1fr] gap-2 sm:mt-7 sm:flex sm:flex-wrap sm:gap-3">
              <Link href="/signup?role=youth" className={`${btn} min-h-12 text-center leading-tight max-sm:gap-1.5 max-sm:px-2 sm:px-6`}>
                {L.ctaStart} <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
              </Link>
              <Link href="/signup?role=employer" className={`${btnGhost} min-h-12 text-center leading-tight max-sm:px-2 sm:px-6`}>
                {L.ctaHiring}
              </Link>
            </div>
          </div>
          <HeroPreview t={t} />
          <div className="flex items-center gap-4 border-l-2 border-sand pl-4 md:self-start">
            <strong className="shrink-0 font-heading text-2xl font-bold text-heading">{L.statStrong}</strong>
            <p className="max-w-sm text-sm leading-relaxed text-muted">{L.statText} {L.statText2}</p>
          </div>
        </div>
      </section>

      {/* how it works */}
      <section aria-labelledby="how" className="space-y-5 sm:space-y-8">
        <div className="sm:text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-brand">{L.howEyebrow}</p>
          <h2 id="how" className="mt-1.5 text-balance text-3xl font-bold sm:text-4xl">
            {L.howTitle}
          </h2>
        </div>
        <ol className="grid overflow-hidden rounded-3xl border border-border bg-surface shadow-card sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent sm:shadow-none lg:grid-cols-4">
          {L.steps.map((step, i) => {
            const s = { ...step, ...STEP_ICONS[i] };
            return (
              <li key={s.title} className="group relative flex items-start gap-3 border-b border-border p-4 last:border-b-0 sm:block sm:rounded-3xl sm:border sm:bg-surface sm:p-6 sm:shadow-card sm:transition sm:last:border-b sm:hover:-translate-y-1 sm:hover:shadow-lift">
                <span className="absolute right-5 top-4 hidden font-heading text-5xl font-bold text-border transition group-hover:text-sand sm:block" aria-hidden="true">
                  {i + 1}
                </span>
                <IconTile icon={s.icon} tone={s.tone} />
                <div>
                  <h3 className="text-lg font-bold sm:mt-4 sm:text-xl">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* who it's for */}
      <section aria-labelledby="who" className="space-y-5 sm:space-y-8">
        <div className="sm:text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-lagoon-ink">{L.whoEyebrow}</p>
          <h2 id="who" className="mt-1.5 text-balance text-3xl font-bold sm:text-4xl">
            {L.whoTitle}
          </h2>
        </div>
        <div className="grid gap-3 sm:gap-5 md:grid-cols-3">
          {L.roles.map((roleText, i) => {
            const r = { ...roleText, ...ROLE_META[i] };
            return (
              <div
                key={r.role}
                className={`grid grid-cols-[auto_1fr] items-center gap-x-3 rounded-3xl p-5 shadow-card transition hover:-translate-y-1 hover:shadow-lift sm:flex sm:flex-col sm:items-stretch sm:p-6 ${
                  r.tone === "flame" ? "bg-flame-soft" : r.tone === "lagoon" ? "bg-lagoon-soft" : "bg-sun-soft"
                }`}
              >
                <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-surface shadow-card sm:size-14" aria-hidden="true">
                  <r.icon
                    size={26}
                    className={r.tone === "flame" ? "text-flame-ink" : r.tone === "lagoon" ? "text-lagoon-ink" : "text-sun-ink"}
                  />
                </span>
                <h3 className="text-xl font-bold sm:mt-4 sm:text-2xl">{r.title}</h3>
                <p className="col-span-2 mt-3 text-sm leading-relaxed text-foreground/80 sm:mt-1">{r.body}</p>
                <ul className="col-span-2 mt-3 flex-1 space-y-1.5 text-sm font-semibold text-heading sm:mt-4 sm:space-y-2">
                  {r.points.map((pt) => (
                    <li key={pt} className="flex items-center gap-2">
                      <Check size={16} strokeWidth={3} className="shrink-0 text-lagoon-ink" aria-hidden="true" />
                      {pt}
                    </li>
                  ))}
                </ul>
                <Link href={`/signup?role=${r.role}`} className={`${btn} col-span-2 mt-4 min-h-11 sm:mt-6`}>
                  {r.cta} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            );
          })}
        </div>
        <p className="mx-auto flex max-w-2xl items-start gap-2 text-sm leading-relaxed text-muted sm:items-center sm:justify-center sm:text-center">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-lagoon-ink sm:mt-0" aria-hidden="true" /> {L.safety}
        </p>
      </section>

      {/* pricing teaser */}
      <section className="grid grid-cols-[auto_1fr] items-start gap-3 rounded-3xl border border-border bg-surface p-5 shadow-card sm:flex sm:items-center sm:gap-4 sm:p-8">
        <IconTile icon={Crown} tone="sun" size="lg" />
        <div className="flex-1">
          <p className="font-heading text-2xl font-bold text-heading">{t.billing.pricingTitle}</p>
          <p className="text-muted">{t.billing.pricingSub}</p>
        </div>
        <Link href="/pricing" className={`${btn} col-span-2 min-h-11`}>
          {t.billing.seePlans} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>

      {/* skills strip */}
      <section className="flex flex-wrap justify-center gap-2" aria-label={L.skillsLabel}>
        {L.skills.map((s) => (
          <Tag key={s}>{s}</Tag>
        ))}
      </section>

      {/* closing band */}
      <section className="relative overflow-hidden rounded-[2rem] bg-[#264653] px-5 py-8 text-center sm:px-12 sm:py-14">
        <span className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-[#e76f51]/45 blur-3xl" aria-hidden="true" />
        <span className="absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-[#2a9d8f]/50 blur-3xl" aria-hidden="true" />
        <span className="absolute left-1/2 top-0 h-40 w-40 -translate-x-1/2 rounded-full bg-[#e9c46a]/25 blur-3xl" aria-hidden="true" />
        <HeartHandshake size={40} className="relative mx-auto text-[#e9c46a]" aria-hidden="true" />
        <h2 className="relative mt-4 text-balance text-3xl font-bold text-[#fbf6ec] sm:text-5xl">{L.bandTitle}</h2>
        <p className="relative mx-auto mt-3 max-w-xl leading-relaxed text-[#e9dfcf] sm:mt-4 sm:text-lg">{L.bandText}</p>
        <Link
          href="/signup"
          className="relative mt-8 inline-flex items-center gap-2 rounded-full bg-[#f4a261] px-7 py-3.5 font-bold text-[#264653] shadow-lift transition hover:-translate-y-0.5 hover:brightness-105"
        >
          {t.common.joinFree} <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
