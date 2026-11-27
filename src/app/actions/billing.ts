"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { ensureCustomer, getStripe, isBillingInterval, premiumPriceId, syncCustomer, syncSubscription } from "@/lib/stripe";
import { isPremium } from "@/lib/types";
import { isDemoBilling, isDemoInterval, parseDemoSub } from "@/lib/billing-demo";
import { activateDemoPremium, setDemoCancel } from "@/lib/billing-demo-server";
import { getLang } from "@/lib/i18n/server";
import { siteUrl } from "@/lib/site-url";

/** Starts Stripe Checkout for Premium. Employers only, and never a second subscription. */
export async function startCheckout(interval: string) {
  if (!isBillingInterval(interval)) redirect("/pricing?error=1");
  const { user, profile } = await requireUser();
  if (profile.role !== "employer") redirect("/pricing");
  if (isPremium(profile)) redirect("/billing");
  // no Stripe keys: a pretend checkout page, nothing is charged
  if (isDemoBilling()) redirect(`/billing/demo-checkout?interval=${interval}`);
  const stripe = getStripe();
  if (!stripe) redirect("/pricing?error=1");

  let url: string | null = null;
  let alreadyPaying = false;
  try {
    const customer = await ensureCustomer(stripe, user, profile);
    // paid earlier but the plan wasn't saved (closed tab, missed webhook)? sync instead of charging again
    const synced = await syncCustomer(stripe, customer, user.id);
    if (synced.ok && synced.active) {
      alreadyPaying = true;
    } else {
      // Stripe sends people back to the website, never to a Vercel deployment URL
      const base = siteUrl();
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer,
        line_items: [{ price: await premiumPriceId(stripe, interval), quantity: 1 }],
        client_reference_id: user.id,
        subscription_data: { metadata: { user_id: user.id } },
        success_url: `${base}/billing?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}/pricing?canceled=1`,
        allow_promotion_codes: true,
        billing_address_collection: "auto",
        locale: (await getLang()) === "bg" ? "bg" : "en",
      });
      url = session.url;
    }
  } catch (err) {
    console.error("startCheckout failed", err);
  }
  if (alreadyPaying) {
    revalidatePath("/billing");
    redirect("/billing");
  }
  redirect(url ?? "/pricing?error=1");
}

/** Demo billing: the "Pay" button of the pretend checkout page. Charges nothing and starts Premium. */
export async function confirmDemoPayment(interval: string) {
  const { user, profile } = await requireUser();
  if (!isDemoBilling() || profile.role !== "employer" || !isDemoInterval(interval)) redirect("/pricing");
  if (isPremium(profile)) redirect("/billing");
  const ok = await activateDemoPremium(user.id, interval);
  revalidatePath("/billing");
  revalidatePath("/pricing");
  redirect(ok ? "/billing?demo=paid" : "/billing?error=1");
}

/** Stripe's hosted page for invoices and payment methods. */
export async function openBillingPortal() {
  const { profile } = await requireUser();
  const stripe = getStripe();
  let url: string | null = null;
  if (stripe && profile.stripe_customer_id) {
    try {
      const portal = await stripe.billingPortal.sessions.create({
        customer: profile.stripe_customer_id,
        return_url: `${siteUrl()}/billing`,
      });
      url = portal.url;
    } catch (err) {
      console.error("billing portal failed", err);
    }
  }
  redirect(url ?? "/billing?portal=unavailable");
}

/** Cancel (or undo cancelling) at the end of the paid period. */
export async function setCancelAtPeriodEnd(cancel: boolean) {
  const { user, profile } = await requireUser();
  if (isDemoBilling()) {
    if (!parseDemoSub(profile.stripe_subscription_id)) redirect("/billing?portal=unavailable");
    const ok = await setDemoCancel(user.id, profile.stripe_subscription_id, cancel);
    revalidatePath("/billing");
    if (!ok) redirect("/billing?error=1");
    return;
  }
  const stripe = getStripe();
  if (!stripe || !profile.stripe_subscription_id) redirect("/billing?portal=unavailable");
  let failed = false;
  try {
    const sub = await stripe.subscriptions.update(profile.stripe_subscription_id, { cancel_at_period_end: cancel });
    await syncSubscription(stripe, sub, user.id);
  } catch (err) {
    console.error("cancel at period end failed", err);
    failed = true;
  }
  revalidatePath("/billing");
  if (failed) redirect("/billing?error=1");
}
