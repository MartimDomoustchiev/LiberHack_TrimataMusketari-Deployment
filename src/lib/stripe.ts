import "server-only";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";

/** Premium for employers. Prices exclude VAT. Amounts in euro cents. */
export const PREMIUM = {
  monthly: { lookupKey: "oneforall_premium_monthly", amount: 2900, interval: "month" as const },
  yearly: { lookupKey: "oneforall_premium_yearly", amount: 29000, interval: "year" as const },
};
export type BillingInterval = keyof typeof PREMIUM;

const PRODUCT_ID = "oneforall_premium";

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  return key ? new Stripe(key) : null;
}

export function isTestMode(): boolean {
  return (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");
}

/** Finds the Premium price by lookup key, creating the product and price on first use. */
export async function premiumPriceId(stripe: Stripe, interval: BillingInterval): Promise<string> {
  const plan = PREMIUM[interval];
  const found = await stripe.prices.list({ lookup_keys: [plan.lookupKey], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;

  try {
    await stripe.products.retrieve(PRODUCT_ID);
  } catch {
    await stripe.products.create({
      id: PRODUCT_ID,
      name: "OneForAll Premium",
      description: "Unlimited AI searches and conversations for employers",
    });
  }
  const price = await stripe.prices.create({
    product: PRODUCT_ID,
    currency: "eur",
    unit_amount: plan.amount,
    recurring: { interval: plan.interval },
    lookup_key: plan.lookupKey,
    tax_behavior: "exclusive",
  });
  return price.id;
}

/**
 * Writes the subscription state onto the user's profile with the service role
 * (billing columns can't be changed by users themselves).
 */
export async function applySubscription(sub: Stripe.Subscription, userId?: string): Promise<{ ok: boolean; error?: string }> {
  const uid = userId ?? sub.metadata?.user_id;
  if (!uid) return { ok: false, error: "subscription has no user_id" };
  const active = ["active", "trialing", "past_due"].includes(sub.status);
  const periodEnd = sub.items.data[0]?.current_period_end;
  const { error } = await createAdminClient()
    .from("profiles")
    .update({
      plan: active ? "premium" : "free",
      plan_renews_at: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      stripe_subscription_id: sub.id,
      stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    })
    .eq("id", uid);
  return error ? { ok: false, error: error.message } : { ok: true };
}
