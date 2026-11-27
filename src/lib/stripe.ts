import "server-only";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { billingMode } from "@/lib/billing-demo";

/** Premium for employers. Prices exclude VAT. Amounts in euro cents. */
export const PREMIUM = {
  monthly: { lookupKey: "oneforall_premium_monthly", amount: 2900, interval: "month" as const },
  yearly: { lookupKey: "oneforall_premium_yearly", amount: 29000, interval: "year" as const },
};
export type BillingInterval = keyof typeof PREMIUM;

const PRODUCT_ID = "oneforall_premium";

/** The Stripe client, or null in demo billing (no key, or BILLING_MODE=demo): then nothing calls Stripe at all. */
export function getStripe(): Stripe | null {
  if (billingMode() === "demo") return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY!);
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
  } catch (err) {
    if ((err as { code?: string }).code !== "resource_missing") throw err;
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
    transfer_lookup_key: true, // an old, archived price may still hold the key
    tax_behavior: "exclusive",
  });
  return price.id;
}

const PREMIUM_LOOKUP_KEYS = new Set<string>(Object.values(PREMIUM).map((p) => p.lookupKey));
const PAYING = new Set<Stripe.Subscription.Status>(["active", "trialing", "past_due"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isBillingInterval(value: unknown): value is BillingInterval {
  return typeof value === "string" && Object.hasOwn(PREMIUM, value);
}

/** Is this one of OUR Premium subscriptions? (The Stripe account may also hold other products.) */
export function isPremiumSubscription(sub: Stripe.Subscription): boolean {
  return sub.items.data.some((item) => {
    const product = typeof item.price.product === "string" ? item.price.product : item.price.product?.id;
    return product === PRODUCT_ID || PREMIUM_LOOKUP_KEYS.has(item.price.lookup_key ?? "");
  });
}

function periodEnd(sub: Stripe.Subscription): number {
  return Math.max(0, ...sub.items.data.map((i) => i.current_period_end ?? 0));
}

/** When a paying subscription stops: at period end (cancel_at_period_end) or on a set date (cancel_at). */
export function endsAt(sub: Stripe.Subscription): number | null {
  if (sub.cancel_at_period_end) return periodEnd(sub) || null;
  return sub.cancel_at ?? null;
}

const customerIdOf = (c: string | Stripe.Customer | Stripe.DeletedCustomer) => (typeof c === "string" ? c : c.id);

export type SyncResult = { ok: true; active: Stripe.Subscription | null } | { ok: false; error: string };

/**
 * Recomputes the plan from ALL of the customer's Premium subscriptions and saves it on the profile
 * (service role; users can't change billing columns). Looking at every subscription means
 * duplicates and Stripe events that arrive late or out of order can't downgrade a paying customer.
 */
export async function syncCustomer(stripe: Stripe, customerId: string, userId: string): Promise<SyncResult> {
  if (!UUID.test(userId)) return { ok: false, error: "invalid user id" };
  const subs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 });
  const premium = subs.data.filter(isPremiumSubscription);
  const paying = premium.filter((s) => PAYING.has(s.status)).sort((a, b) => periodEnd(b) - periodEnd(a));
  const active = paying[0] ?? null;
  const latest = active ?? [...premium].sort((a, b) => b.created - a.created)[0] ?? null;
  const { error } = await createAdminClient()
    .from("profiles")
    .update({
      plan: active ? "premium" : "free",
      plan_renews_at: active && periodEnd(active) ? new Date(periodEnd(active) * 1000).toISOString() : null,
      stripe_subscription_id: latest?.id ?? null,
      stripe_customer_id: customerId,
    })
    .eq("id", userId)
    .eq("role", "employer");
  return error ? { ok: false, error: error.message } : { ok: true, active };
}

/** Which of our users a Stripe customer belongs to (metadata hint, saved customer id, or customer metadata). */
export async function userIdForCustomer(stripe: Stripe, customerId: string, hint?: string | null): Promise<string | null> {
  if (hint && UUID.test(hint)) return hint;
  const { data } = await createAdminClient().from("profiles").select("id").eq("stripe_customer_id", customerId).maybeSingle();
  if (data?.id) return data.id as string;
  const customer = await stripe.customers.retrieve(customerId);
  const meta = "deleted" in customer && customer.deleted ? null : (customer as Stripe.Customer).metadata?.user_id;
  return meta && UUID.test(meta) ? meta : null;
}

/** Syncs the plan for whoever owns this subscription. Ignores subscriptions that aren't ours. */
export async function syncSubscription(stripe: Stripe, sub: Stripe.Subscription, userId?: string | null): Promise<SyncResult | null> {
  if (!isPremiumSubscription(sub)) return null;
  const customerId = customerIdOf(sub.customer);
  const uid = await userIdForCustomer(stripe, customerId, userId ?? sub.metadata?.user_id);
  return uid ? syncCustomer(stripe, customerId, uid) : null;
}

/**
 * The user's Stripe customer: the saved one if it still exists, else one found by metadata,
 * else a new one. Saves the id on the profile.
 */
export async function ensureCustomer(
  stripe: Stripe,
  user: { id: string; email?: string | null },
  profile: { stripe_customer_id?: string | null; company_name: string; full_name: string },
): Promise<string> {
  const save = async (id: string) => {
    if (id !== profile.stripe_customer_id) {
      await createAdminClient().from("profiles").update({ stripe_customer_id: id }).eq("id", user.id);
    }
    return id;
  };
  if (profile.stripe_customer_id) {
    try {
      const existing = await stripe.customers.retrieve(profile.stripe_customer_id);
      if (!("deleted" in existing && existing.deleted)) return existing.id;
    } catch (err) {
      if ((err as { code?: string }).code !== "resource_missing") throw err;
    }
  }
  try {
    const found = await stripe.customers.search({ query: `metadata['user_id']:'${user.id}'`, limit: 1 });
    if (found.data[0]) return save(found.data[0].id);
  } catch {
    // search isn't available everywhere; creating a new customer is fine
  }
  const created = await stripe.customers.create({
    email: user.email ?? undefined,
    name: profile.company_name || profile.full_name,
    metadata: { user_id: user.id },
  });
  return save(created.id);
}
