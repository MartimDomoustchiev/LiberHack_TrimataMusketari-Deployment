import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CreditCard, FlaskConical } from "lucide-react";
import { SubmitButton } from "@/components/action-form";
import { Card, PageHeader, btn, btnGhost } from "@/components/ui";
import { confirmDemoPayment } from "@/app/actions/billing";
import { isDemoBilling, isDemoInterval } from "@/lib/billing-demo";
import { PREMIUM } from "@/lib/stripe";
import { requireOnboarded } from "@/lib/session";
import { isPremium } from "@/lib/types";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.billing.demoCheckoutTitle, robots: { index: false } };
}

/**
 * The pretend checkout of demo billing. It collects NO card details: the card below is a picture with the
 * well-known test number, and the button only starts Premium. Only reachable when there are no Stripe keys.
 */
export default async function DemoCheckoutPage({ searchParams }: PageProps<"/billing/demo-checkout">) {
  if (!isDemoBilling()) notFound();
  const [sp, { t }, { profile }] = await Promise.all([searchParams, getT(), requireOnboarded()]);
  if (profile.role !== "employer") redirect("/pricing?notice=employers");
  if (isPremium(profile)) redirect("/billing");
  const interval = typeof sp.interval === "string" && isDemoInterval(sp.interval) ? sp.interval : "monthly";
  const B = t.billing;
  const euros = PREMIUM[interval].amount / 100;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader icon={CreditCard} tone="sun" title={B.demoCheckoutTitle} subtitle={B.demoCheckoutSub} />

      <p className="flex items-start gap-2 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">
        <FlaskConical size={18} className="mt-0.5 shrink-0" aria-hidden="true" /> {B.demoNote}
      </p>

      <Card className="space-y-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-heading text-xl font-bold text-heading">{B.premiumPlan}</p>
          <p className="font-heading text-2xl font-bold text-heading">
            €{euros} <span className="text-sm font-semibold text-muted">{interval === "yearly" ? B.perYear : B.perMonth}</span>
          </p>
        </div>

        {/* a picture of a card, not a form: nothing here can be typed into or sent */}
        <div role="img" aria-label={B.demoCardAria} className="rounded-2xl bg-linear-to-br from-[#2e2a40] to-[#6d55f0] p-5 text-white">
          <p className="text-xs uppercase tracking-widest text-white/70">{B.demoCardLabel}</p>
          <p className="mt-3 font-mono text-xl tracking-widest">4242 4242 4242 4242</p>
          <p className="mt-3 text-sm text-white/80">12 / 34 · 123</p>
        </div>

        <form action={confirmDemoPayment.bind(null, interval)} className="flex flex-wrap gap-2">
          <SubmitButton className={btn} pendingLabel={t.common.loading}>
            {B.demoPay(euros)}
          </SubmitButton>
          <Link href="/pricing" className={btnGhost}>
            {t.common.cancel}
          </Link>
        </form>
      </Card>
    </div>
  );
}
