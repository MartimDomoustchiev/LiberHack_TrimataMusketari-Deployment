"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { applySubscription, getStripe, premiumPriceId, type BillingInterval } from "@/lib/stripe";
import { getLang } from "@/lib/i18n/server";

async function origin() {
  const h = await headers();
  return h.get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

/** Starts Stripe Checkout for Premium. Employers only. */
export async function startCheckout(interval: BillingInterval) {
  const { user, profile } = await requireUser();
  if (profile.role !== "employer") redirect("/pricing");
  const stripe = getStripe();
  if (!stripe) redirect("/pricing?error=1");

  let url: string | null = null;
  try {
    let customer = profile.stripe_customer_id ?? null;
    if (!customer) {
      const created = await stripe.customers.create({
        email: user.email ?? undefined,
        name: profile.company_name || profile.full_name,
        metadata: { user_id: user.id },
      });
      customer = created.id;
      // remember the customer (ignored if the premium migration hasn't run yet)
      await createAdminClient().from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
    }

    const base = await origin();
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
  } catch (err) {
    console.error("startCheckout failed", err);
  }
  redirect(url ?? "/pricing?error=1");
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
        return_url: `${await origin()}/billing`,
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
  const stripe = getStripe();
  if (!stripe || !profile.stripe_subscription_id) return;
  const sub = await stripe.subscriptions.update(profile.stripe_subscription_id, { cancel_at_period_end: cancel });
  await applySubscription(sub, user.id);
  revalidatePath("/billing");
}
