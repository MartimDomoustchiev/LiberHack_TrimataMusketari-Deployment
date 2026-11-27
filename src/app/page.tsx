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

/** Static product preview: floating cards showing the path, an endorsement, the AI CV and a match. */
function HeroPreview({ t }: { t: Dict }) {
  const pv = t.landing.preview;
  return (
    <div className="relative mx-auto h-[430px] w-full max-w-md" aria-hidden="true">
      <div className="absolute left-0 right-6 top-4 rounded-3xl border border-border bg-surface p-5 shadow-lift">
        <div className="flex items-center gap-3">
          <IconTile icon={Target} tone="flame" size="sm" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{pv.myPath}</p>
            <p className="font-heading text-lg font-bold leading-tight text-heading">{pv.dream}</p>
          </div>
          <span className="ml-auto rounded-full bg-lagoon-soft px-2 py-0.5 text-xs font-bold text-lagoon-ink">60%</span>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-sand-soft">
          <div className="h-full w-3/5 rounded-full bg-linear-to-r from-accent via-accent-2 to-sand" />
        </div>
        <ol className="mt-4 space-y-2.5 text-sm">
          {pv.steps.map((title, i) => {
            const state = PREVIEW_STATES[i];
            return (
            <li key={title} className="flex items-center gap-3">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  state === "done"
                    ? "bg-lagoon text-white"
                    : state === "next"
                      ? "animate-soft-pulse bg-accent text-white"
                      : "border-2 border-border text-muted"
                }`}
              >
                {state === "done" ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className={state === "done" ? "text-muted line-through" : state === "next" ? "font-bold text-heading" : "text-muted"}>
                {title}
              </span>
              {state === "next" && <span className="ml-auto rounded-full bg-flame-soft px-2 py-0.5 text-[10px] font-bold text-flame-ink">{pv.next}</span>}
            </li>
            );
          })}
        </ol>
      </div>

      <div className="absolute -right-2 top-0 rotate-6 rounded-2xl bg-sand px-3 py-2 text-sm font-bold text-on-sand shadow-lift">
        {pv.match}
      </div>

      <div className="absolute bottom-16 left-6 right-0 -rotate-2 rounded-2xl border border-border bg-surface p-3.5 shadow-lift">
        <div className="flex items-center gap-2.5">
          <Avatar name="Ivana Koleva" size={34} />
          <div className="min-w-0">
            <p className="text-sm font-bold text-heading">{pv.endorsed}</p>
            <p className="truncate text-xs text-muted">{pv.quote}</p>
          </div>
          <BadgeCheck className="ml-auto shrink-0 text-lagoon" size={20} />
        </div>
      </div>

      <div className="absolute bottom-0 left-0 flex rotate-1 items-center gap-2.5 rounded-2xl bg-[#264653] px-4 py-3 text-sm font-bold text-white shadow-lift">
        <WandSparkles size={18} className="text-[#e9c46a]" />
        {pv.cvReady}
      </div>
    </div>
  );
}

export default async function Home() {
  const { t } = await getT();
  const L = t.landing;
  return (
    <div className="space-y-24">
      {/* hero */}
      <section className="relative -mt-8 pb-6 pt-10 sm:pt-16">
        <div
          className="bg-mesh pointer-events-none absolute inset-y-0 left-1/2 -z-10 w-screen -translate-x-1/2 [mask-image:linear-gradient(to_bottom,black_65%,transparent)]"
          aria-hidden="true"
        />
        <div className="grid items-center gap-12 md:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface/80 px-3 py-1.5 text-sm font-bold text-heading shadow-card">
              <Sparkles size={15} className="text-accent" aria-hidden="true" />
              {L.badge}
            </p>
            <h1 className="text-5xl font-bold leading-[1.04] sm:text-6xl lg:text-7xl">
              {L.h1a} <span className="text-gradient">{L.h1highlight}</span> {L.h1b}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              {L.sub}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup?role=youth" className={`${btn} px-6 py-3 text-base`}>
                {L.ctaStart} <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link href="/signup?role=employer" className={`${btnGhost} px-6 py-3 text-base`}>
                {L.ctaHiring}
              </Link>
            </div>
            <div className="mt-8 flex items-center gap-3">
              <div className="flex -space-x-2.5">
                {["Teodora M", "Georgi P", "Elena D", "Viktor A"].map((n) => (
                  <span key={n} className="rounded-full ring-2 ring-background">
                    <Avatar name={n} size={34} />
                  </span>
                ))}
              </div>
              <p className="text-sm text-muted">
                <strong className="text-heading">{L.statStrong}</strong> {L.statText}
                <br className="hidden sm:block" /> {L.statText2}
              </p>
            </div>
          </div>
          <HeroPreview t={t} />
        </div>
      </section>

      {/* how it works */}
      <section aria-labelledby="how" className="space-y-8">
        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-brand">{L.howEyebrow}</p>
          <h2 id="how" className="mt-2 text-4xl font-bold">
            {L.howTitle}
          </h2>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {L.steps.map((step, i) => {
            const s = { ...step, ...STEP_ICONS[i] };
            return (
            <li key={s.title} className="group relative rounded-3xl border border-border bg-surface p-6 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
              <span className="absolute right-5 top-4 font-heading text-5xl font-bold text-border transition group-hover:text-sand" aria-hidden="true">
                {i + 1}
              </span>
              <IconTile icon={s.icon} tone={s.tone} size="lg" />
              <p className="mt-4 font-heading text-xl font-bold text-heading">{s.title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
            </li>
            );
          })}
        </ol>
      </section>

      {/* who it's for */}
      <section aria-labelledby="who" className="space-y-8">
        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-lagoon-ink">{L.whoEyebrow}</p>
          <h2 id="who" className="mt-2 text-4xl font-bold">
            {L.whoTitle}
          </h2>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {L.roles.map((roleText, i) => {
            const r = { ...roleText, ...ROLE_META[i] };
            return (
            <div
              key={r.role}
              className={`flex flex-col rounded-3xl p-6 shadow-card transition hover:-translate-y-1 hover:shadow-lift ${
                r.tone === "flame" ? "bg-flame-soft" : r.tone === "lagoon" ? "bg-lagoon-soft" : "bg-sun-soft"
              }`}
            >
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-surface shadow-card" aria-hidden="true">
                <r.icon
                  size={26}
                  className={r.tone === "flame" ? "text-flame-ink" : r.tone === "lagoon" ? "text-lagoon-ink" : "text-sun-ink"}
                />
              </span>
              <p className="mt-4 font-heading text-2xl font-bold text-heading">{r.title}</p>
              <p className="mt-1 text-sm text-foreground/80">{r.body}</p>
              <ul className="mt-4 flex-1 space-y-2 text-sm font-semibold text-heading">
                {r.points.map((pt) => (
                  <li key={pt} className="flex items-center gap-2">
                    <Check size={16} strokeWidth={3} className="shrink-0 text-lagoon-ink" aria-hidden="true" />
                    {pt}
                  </li>
                ))}
              </ul>
              <Link href={`/signup?role=${r.role}`} className={`${btn} mt-6`}>
                {r.cta} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            );
          })}
        </div>
        <p className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-muted">
          <ShieldCheck size={16} className="text-lagoon" aria-hidden="true" /> {L.safety}
        </p>
      </section>

      {/* pricing teaser */}
      <section className="flex flex-col items-center gap-4 rounded-[2rem] border border-border bg-surface p-8 text-center shadow-card sm:flex-row sm:text-left">
        <IconTile icon={Crown} tone="sun" size="lg" />
        <div className="flex-1">
          <p className="font-heading text-2xl font-bold text-heading">{t.billing.pricingTitle}</p>
          <p className="text-muted">{t.billing.pricingSub}</p>
        </div>
        <Link href="/pricing" className={btn}>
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
      <section className="relative overflow-hidden rounded-[2rem] bg-[#264653] px-6 py-14 text-center sm:px-12">
        <span className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-[#e76f51]/45 blur-3xl" aria-hidden="true" />
        <span className="absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-[#2a9d8f]/50 blur-3xl" aria-hidden="true" />
        <span className="absolute left-1/2 top-0 h-40 w-40 -translate-x-1/2 rounded-full bg-[#e9c46a]/25 blur-3xl" aria-hidden="true" />
        <HeartHandshake size={40} className="relative mx-auto text-[#e9c46a]" aria-hidden="true" />
        <h2 className="relative mt-4 text-4xl font-bold text-[#fbf6ec] sm:text-5xl">{L.bandTitle}</h2>
        <p className="relative mx-auto mt-4 max-w-xl text-lg text-[#e9dfcf]">{L.bandText}</p>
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
