import { redirect } from "next/navigation";
import { CircleCheck, CreditCard, Crown, MessageCircle, Search, TriangleAlert } from "lucide-react";
import { requireOnboarded } from "@/lib/session";
import { openBillingPortal, setCancelAtPeriodEnd, startCheckout } from "@/app/actions/billing";
import { Card, IconTile, PageHeader, btn, btnGhost } from "@/components/ui";
import { SubmitButton } from "@/components/action-form";
import { endsAt, getStripe, isTestMode, syncCustomer } from "@/lib/stripe";
import { isDemoBilling, parseDemoSub } from "@/lib/billing-demo";
import { settleDemoPlan } from "@/lib/billing-demo-server";
import { FREE_LIMITS, isPremium } from "@/lib/types";
import { loadPrivateFields } from "@/lib/profile-columns";
import { formatDate, getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.billing };
}

export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const { supabase, user, profile } = await requireOnboarded();
  if (profile.role !== "employer") redirect("/pricing?notice=employers");
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  const B = t.billing;
  const stripe = getStripe();
  const demo = isDemoBilling();

  // Demo billing (no Stripe keys): renewals and cancellations are applied here, when the page is opened
  if (demo) await settleDemoPlan(user.id, profile.stripe_subscription_id, profile.plan_renews_at);

  // Returning from Stripe Checkout: confirm the payment with Stripe directly (works without webhooks).
  let notice: { tone: "ok" | "warn"; text: string } | null = null;
  let synced = false;
  if (typeof sp.session_id === "string" && stripe) {
    try {
      const session = await stripe.checkout.sessions.retrieve(sp.session_id);
      const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
      if (session.client_reference_id === user.id && session.status === "complete" && customerId) {
        const result = await syncCustomer(stripe, customerId, user.id);
        synced = true;
        if (!result.ok) notice = { tone: "warn", text: B.saveFailed };
        else notice = result.active && ["active", "trialing"].includes(result.active.status) ? { tone: "ok", text: B.success } : { tone: "warn", text: B.successPending };
      } else {
        notice = { tone: "warn", text: B.successPending };
      }
    } catch (err) {
      console.error("checkout session check failed", err);
      notice = { tone: "warn", text: B.successPending };
    }
  }
  if (demo && sp.demo === "paid") notice = { tone: "ok", text: B.success };
  if (sp.portal === "unavailable") notice = { tone: "warn", text: B.portalUnavailable };
  if (sp.error) notice = { tone: "warn", text: B.error };

  // Paid but never came back (closed the tab), or a renewal event was missed? Ask Stripe and sync.
  const renewalOverdue = isOverdue(profile.plan_renews_at);
  if (!synced && stripe && (!isPremium(profile) || renewalOverdue)) {
    try {
      const customerId = profile.stripe_customer_id;
      if (customerId) {
        const result = await syncCustomer(stripe, customerId, user.id);
        if (!result.ok && !notice) notice = { tone: "warn", text: B.saveFailed };
      }
    } catch (err) {
      console.error("subscription sync failed", err);
    }
  }

  // Re-read the plan after a possible change. A different column list than the earlier profile read,
  // because Next.js reuses identical requests within one render and would return the old plan.
  const { data: planCol } = await supabase.from("profiles").select("plan").eq("id", user.id).maybeSingle();
  const me = { ...profile, ...(planCol ?? {}), ...(await loadPrivateFields(supabase, user.id)) };
  const premium = isPremium(me);

  let cancelAt: number | null = null;
  const demoSub = parseDemoSub(me.stripe_subscription_id);
  if (premium && demo && demoSub?.ending && me.plan_renews_at) cancelAt = Math.floor(new Date(me.plan_renews_at).getTime() / 1000);
  if (premium && stripe && me.stripe_subscription_id) {
    try {
      cancelAt = endsAt(await stripe.subscriptions.retrieve(me.stripe_subscription_id));
    } catch {
      cancelAt = null;
    }
  }

  const { data: contacts } = await supabase.rpc("contacts_this_month");
  const since = hoursAgo(24);
  const { count: searches } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("route", "match")
    .gte("called_at", since);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader icon={CreditCard} tone="sun" title={B.title} subtitle={B.sub} />

      {notice && (
        <p
          role="status"
          className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-sm font-semibold ${notice.tone === "ok" ? "bg-success-soft text-success" : "bg-sun-soft text-sun-ink"}`}
        >
          {notice.tone === "ok" ? <CircleCheck size={18} aria-hidden="true" /> : <TriangleAlert size={18} aria-hidden="true" />} {notice.text}
        </p>
      )}

      {premium ? (
        <div className="relative overflow-hidden rounded-2xl bg-ink-band p-6 text-white shadow-lift">
          <span className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-[#6d55f0]/40 blur-3xl" aria-hidden="true" />
          <div className="relative flex items-center gap-4">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-[#ffb36b]" aria-hidden="true">
              <Crown size={26} />
            </span>
            <div>
              <p className="font-heading text-2xl font-bold text-white">{B.premiumActive}</p>
              {me.plan_renews_at && (
                <p className="text-sm text-[#dcd8ea]">
                  {cancelAt ? B.cancelsOn(formatDate(t, new Date(cancelAt * 1000).toISOString())) : B.renews(formatDate(t, me.plan_renews_at))}
                </p>
              )}
            </div>
          </div>
          <div className="relative mt-6 flex flex-wrap gap-2">
            {!demo && (
              <form action={openBillingPortal}>
                <SubmitButton className="rounded-full bg-[#ec7000] px-5 py-2.5 text-sm font-bold text-[#1a1206] disabled:opacity-60">{B.manage}</SubmitButton>
              </form>
            )}
            <form action={setCancelAtPeriodEnd.bind(null, !cancelAt)}>
              <SubmitButton className="rounded-full border border-white/30 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-60">{cancelAt ? B.resume : B.cancel}</SubmitButton>
            </form>
          </div>
        </div>
      ) : (
        <Card className="space-y-5">
          <div className="flex items-center gap-3">
            <IconTile icon={Crown} tone="sun" />
            <div>
              <p className="font-heading text-xl font-bold text-heading">{B.freeActive}</p>
              <p className="text-sm text-muted">{B.premiumNote}</p>
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-bold text-heading">{B.usage}</p>
            <ul className="grid gap-3 sm:grid-cols-2">
              <Usage
                icon={MessageCircle}
                label={B.contactsUsed(Math.min(Number(contacts ?? 0), FREE_LIMITS.contactsPerMonth))}
                used={Number(contacts ?? 0)}
                max={FREE_LIMITS.contactsPerMonth}
              />
              <Usage
                icon={Search}
                label={B.searchesUsed(Math.min(searches ?? 0, FREE_LIMITS.aiSearchesPerDay))}
                used={searches ?? 0}
                max={FREE_LIMITS.aiSearchesPerDay}
              />
            </ul>
          </div>
          <div className="flex flex-wrap gap-2">
            <form action={startCheckout.bind(null, "monthly")}>
              <SubmitButton className={btn}>
                <Crown size={16} aria-hidden="true" /> {B.upgradeMonthly}
              </SubmitButton>
            </form>
            <form action={startCheckout.bind(null, "yearly")}>
              <SubmitButton className={btnGhost}>{B.upgradeYearly}</SubmitButton>
            </form>
          </div>
          {demo ? (
            <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">{B.demoNote}</p>
          ) : (
            isTestMode() && <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">{B.testMode}</p>
          )}
        </Card>
      )}
    </div>
  );
}

/** Is the paid period over? (a helper, so the page component itself stays pure) */
function isOverdue(renewsAt: string | null | undefined): boolean {
  return Boolean(renewsAt && new Date(renewsAt).getTime() < Date.now());
}

/** Timestamp N hours ago (a helper, so the page component itself stays pure). */
function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function Usage({ icon: Icon, label, used, max }: { icon: typeof Search; label: string; used: number; max: number }) {
  const pct = Math.min(100, Math.round((used / max) * 100));
  return (
    <li className="rounded-2xl bg-surface-2 p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-heading">
        <Icon size={15} aria-hidden="true" /> {label}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-sand-soft" aria-hidden="true">
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-flame" : "bg-lagoon"}`} style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}
