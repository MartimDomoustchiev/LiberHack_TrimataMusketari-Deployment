/**
 * Demo billing: Premium without any payment provider. Used when there is no STRIPE_SECRET_KEY (or when
 * BILLING_MODE=demo), so the whole upgrade, renew and cancel flow can be shown with no real money and no keys.
 * The state lives in two profile columns that already exist: plan_renews_at, and stripe_subscription_id,
 * which holds a marker like "demo:monthly" or "demo:yearly:ending" instead of a Stripe id.
 */
export type DemoInterval = "monthly" | "yearly";
export type DemoSub = { interval: DemoInterval; ending: boolean };

export function billingMode(env: Record<string, string | undefined> = process.env): "stripe" | "demo" {
  return env.BILLING_MODE === "demo" || !env.STRIPE_SECRET_KEY ? "demo" : "stripe";
}

export const isDemoBilling = (env: Record<string, string | undefined> = process.env) => billingMode(env) === "demo";

export function demoSubId(interval: DemoInterval, ending = false): string {
  return `demo:${interval}${ending ? ":ending" : ""}`;
}

/** Reads the marker back; null for a real Stripe id or an empty value. */
export function parseDemoSub(id: string | null | undefined): DemoSub | null {
  const m = /^demo:(monthly|yearly)(:ending)?$/.exec(id ?? "");
  return m ? { interval: m[1] as DemoInterval, ending: Boolean(m[2]) } : null;
}

export function isDemoInterval(value: unknown): value is DemoInterval {
  return value === "monthly" || value === "yearly";
}

/** One paid period after `from`: a month (30 days) or a year (365 days). */
export function addPeriod(from: Date, interval: DemoInterval): Date {
  return new Date(from.getTime() + (interval === "yearly" ? 365 : 30) * 86_400_000);
}

/**
 * What a demo subscription looks like now. A running subscription renews by itself (the period moves on
 * until it is in the future); one marked as ending lapses back to the free plan once its period is over.
 */
export function settleDemo(sub: DemoSub, renewsAt: Date, now: Date): { plan: "premium" | "free"; renewsAt: Date | null } {
  if (renewsAt.getTime() > now.getTime()) return { plan: "premium", renewsAt };
  if (sub.ending) return { plan: "free", renewsAt: null };
  let next = renewsAt;
  while (next.getTime() <= now.getTime()) next = addPeriod(next, sub.interval);
  return { plan: "premium", renewsAt: next };
}
