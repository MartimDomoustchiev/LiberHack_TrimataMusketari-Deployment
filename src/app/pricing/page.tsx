import Link from "next/link";
import { Briefcase, Check, Crown, GraduationCap, ShieldCheck } from "lucide-react";
import { startCheckout } from "@/app/actions/billing";
import { IconTile, btn, btnGhost } from "@/components/ui";
import { SubmitButton } from "@/components/action-form";
import { getOptionalUser } from "@/lib/session";
import { isPremium } from "@/lib/types";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.pricing };
}

export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const [sp, { t }, { profile }] = await Promise.all([searchParams, getT(), getOptionalUser()]);
  const B = t.billing;
  const isEmployer = profile?.role === "employer";
  const premium = profile ? isPremium(profile) : false;

  const Feature = ({ text }: { text: string }) => (
    <li className="flex items-start gap-2 text-sm">
      <Check size={16} strokeWidth={3} className="mt-0.5 shrink-0 text-lagoon-ink" aria-hidden="true" />
      {text}
    </li>
  );

  return (
    <div className="space-y-10">
      <div className="text-center">
        <h1 className="text-4xl font-bold sm:text-5xl">{B.pricingTitle}</h1>
        <p className="mx-auto mt-3 max-w-xl text-lg text-muted">{B.pricingSub}</p>
      </div>

      {sp.canceled && <p role="status" className="mx-auto max-w-xl rounded-2xl bg-sun-soft px-4 py-3 text-center text-sm font-semibold text-sun-ink">{B.canceled}</p>}
      {sp.error && <p role="alert" className="mx-auto max-w-xl rounded-2xl bg-danger-soft px-4 py-3 text-center text-sm text-danger">{B.error}</p>}

      <div className="grid items-stretch gap-5 md:grid-cols-3">
        {/* young people */}
        <div className="flex flex-col rounded-3xl bg-flame-soft p-6 shadow-card">
          <IconTile icon={GraduationCap} tone="flame" size="lg" />
          <p className="mt-4 font-heading text-2xl font-bold text-heading">{B.youthPlan}</p>
          <p className="mt-2 font-heading text-4xl font-bold text-heading">{B.youthPrice}</p>
          <p className="text-sm font-semibold text-flame-ink">{B.youthNote}</p>
          <ul className="mt-5 flex-1 space-y-2">
            {B.youthFeatures.map((f) => (
              <Feature key={f} text={f} />
            ))}
          </ul>
          {!profile && (
            <Link href="/signup?role=youth" className={`${btn} mt-6`}>
              {B.signupYouth}
            </Link>
          )}
        </div>

        {/* employer free */}
        <div className="flex flex-col rounded-3xl border border-border bg-surface p-6 shadow-card">
          <IconTile icon={Briefcase} tone="lagoon" size="lg" />
          <p className="mt-4 font-heading text-2xl font-bold text-heading">{B.freePlan}</p>
          <p className="mt-2 font-heading text-4xl font-bold text-heading">€0</p>
          <p className="text-sm font-semibold text-muted">{B.freeNote}</p>
          <ul className="mt-5 flex-1 space-y-2">
            {B.freeFeatures.map((f) => (
              <Feature key={f} text={f} />
            ))}
          </ul>
          {!profile && (
            <Link href="/signup?role=employer" className={`${btnGhost} mt-6`}>
              {B.signupEmployer}
            </Link>
          )}
          {isEmployer && !premium && <p className="mt-6 text-center text-sm font-bold text-lagoon-ink">{B.currentPlan}</p>}
        </div>

        {/* employer premium */}
        <div className="relative flex flex-col overflow-hidden rounded-3xl bg-[#264653] p-6 text-[#fbf6ec] shadow-lift">
          <span className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#e76f51]/40 blur-3xl" aria-hidden="true" />
          <span className="absolute -bottom-12 -left-6 h-40 w-40 rounded-full bg-[#2a9d8f]/40 blur-3xl" aria-hidden="true" />
          <span className="absolute right-5 top-5 rounded-full bg-[#e9c46a] px-3 py-1 text-xs font-bold text-[#264653]">{B.popular}</span>
          <span className="relative inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-[#e9c46a]" aria-hidden="true">
            <Crown size={26} />
          </span>
          <p className="relative mt-4 font-heading text-2xl font-bold text-white">{B.premiumPlan}</p>
          <p className="relative mt-2 font-heading text-4xl font-bold text-white">
            €29 <span className="text-base font-semibold text-[#d8e6e8]">{B.perMonth}</span>
          </p>
          <p className="relative text-sm text-[#e9dfcf]">
            {B.exVat} · {B.yearlyNote}
          </p>
          <p className="relative text-sm font-semibold text-[#f4a261]">{B.premiumNote}</p>
          <ul className="relative mt-5 flex-1 space-y-2">
            {B.premiumFeatures.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm">
                <Check size={16} strokeWidth={3} className="mt-0.5 shrink-0 text-[#e9c46a]" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
          <div className="relative mt-6 space-y-2">
            {isEmployer && !premium && (
              <>
                <form action={startCheckout.bind(null, "monthly")}>
                  <SubmitButton className="w-full rounded-full bg-[#f4a261] px-5 py-3 font-bold text-[#264653] transition hover:brightness-105 disabled:opacity-60">{B.upgradeMonthly}</SubmitButton>
                </form>
                <form action={startCheckout.bind(null, "yearly")}>
                  <SubmitButton className="w-full rounded-full border border-white/30 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/10 disabled:opacity-60">{B.upgradeYearly}</SubmitButton>
                </form>
              </>
            )}
            {isEmployer && premium && (
              <Link href="/billing" className="block rounded-full bg-[#f4a261] px-5 py-3 text-center font-bold text-[#264653]">
                {B.currentPlan} ✓
              </Link>
            )}
            {!profile && (
              <Link href="/signup?role=employer" className="block rounded-full bg-[#f4a261] px-5 py-3 text-center font-bold text-[#264653]">
                {B.signupEmployer}
              </Link>
            )}
            {profile && !isEmployer && <p className="text-center text-sm text-[#e9dfcf]">{B.employersOnly}</p>}
          </div>
        </div>
      </div>

      <p className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-muted">
        <ShieldCheck size={16} className="text-lagoon" aria-hidden="true" /> {t.landing.safety}
      </p>
    </div>
  );
}
