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
      <Check size={16} strokeWidth={3} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
      {text}
    </li>
  );

  return (
    <div className="space-y-10">
      <div className="text-center">
        <h1 className="text-4xl font-bold sm:text-5xl">{B.pricingTitle}</h1>
        <p className="mx-auto mt-3 max-w-xl text-lg text-muted">{B.pricingSub}</p>
      </div>

      {sp.notice === "employers" && (
        <p role="status" className="mx-auto max-w-xl rounded-2xl bg-surface-2 px-4 py-3 text-center text-sm font-semibold text-heading">{B.employersOnly}</p>
      )}
      {sp.canceled && <p role="status" className="mx-auto max-w-xl rounded-2xl bg-sun-soft px-4 py-3 text-center text-sm font-semibold text-sun-ink">{B.canceled}</p>}
      {sp.error && <p role="alert" className="mx-auto max-w-xl rounded-2xl bg-danger-soft px-4 py-3 text-center text-sm text-danger">{B.error}</p>}

      <div className="grid items-stretch gap-5 md:grid-cols-3">
        {/* young people */}
        <div className="flex flex-col rounded-2xl border border-border bg-surface p-6 sm:p-7">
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
            <Link href="/signup?role=youth" className={`${btn} mt-6 rounded-xl`}>
              {B.signupYouth}
            </Link>
          )}
        </div>

        {/* employer free */}
        <div className="flex flex-col rounded-2xl border border-line-warm bg-sand-soft p-6 sm:p-7">
          <IconTile icon={Briefcase} tone="night" size="lg" />
          <p className="mt-4 font-heading text-2xl font-bold text-heading">{B.freePlan}</p>
          <p className="mt-2 font-heading text-4xl font-bold text-heading">€0</p>
          <p className="text-sm font-semibold text-muted">{B.freeNote}</p>
          <ul className="mt-5 flex-1 space-y-2">
            {B.freeFeatures.map((f) => (
              <Feature key={f} text={f} />
            ))}
          </ul>
          {!profile && (
            <Link href="/signup?role=employer" className={`${btnGhost} mt-6 rounded-xl`}>
              {B.signupEmployer}
            </Link>
          )}
          {isEmployer && !premium && <p className="mt-6 text-center text-sm font-bold text-lagoon-ink">{B.currentPlan}</p>}
        </div>

        {/* employer premium */}
        <div className="relative flex flex-col rounded-2xl border border-line-cool bg-lavender p-6 sm:p-7">
          <span className="absolute right-5 top-6 rounded-full bg-lagoon px-3 py-1 text-xs font-bold text-lagoon-fg">{B.popular}</span>
          <IconTile icon={Crown} tone="lagoon" size="lg" />
          <p className="mt-4 font-heading text-2xl font-bold text-heading">{B.premiumPlan}</p>
          <p className="mt-2 font-heading text-4xl font-bold text-heading">
            €29 <span className="text-base font-semibold text-muted">{B.perMonth}</span>
          </p>
          <p className="text-sm text-muted">
            {B.exVat} · {B.yearlyNote}
          </p>
          <p className="text-sm font-semibold text-lagoon-ink">{B.premiumNote}</p>
          <ul className="mt-5 flex-1 space-y-2">
            {B.premiumFeatures.map((f) => (
              <Feature key={f} text={f} />
            ))}
          </ul>
          <div className="relative mt-6 space-y-2">
            {isEmployer && !premium && (
              <>
                <form action={startCheckout.bind(null, "monthly")}>
                  <SubmitButton className="w-full rounded-xl bg-lagoon px-5 py-3 font-bold text-lagoon-fg transition hover:brightness-110 disabled:opacity-60">{B.upgradeMonthly}</SubmitButton>
                </form>
                <form action={startCheckout.bind(null, "yearly")}>
                  <SubmitButton className="w-full rounded-xl border border-lagoon/40 bg-surface px-5 py-2.5 text-sm font-bold text-lagoon-ink transition hover:border-lagoon disabled:opacity-60">{B.upgradeYearly}</SubmitButton>
                </form>
              </>
            )}
            {isEmployer && premium && (
              <Link href="/billing" className="block rounded-xl bg-lagoon px-5 py-3 text-center font-bold text-lagoon-fg">
                {B.currentPlan} ✓
              </Link>
            )}
            {!profile && (
              <Link href="/signup?role=employer" className="block rounded-xl bg-lagoon px-5 py-3 text-center font-bold text-lagoon-fg">
                {B.signupEmployer}
              </Link>
            )}
            {profile && !isEmployer && <p className="text-center text-sm text-muted">{B.employersOnly}</p>}
          </div>
        </div>
      </div>

      <p className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-muted">
        <ShieldCheck size={16} className="text-lagoon-ink" aria-hidden="true" /> {t.landing.safety}
      </p>
    </div>
  );
}
