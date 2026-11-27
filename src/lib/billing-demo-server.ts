import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { addPeriod, demoSubId, isDemoBilling, parseDemoSub, settleDemo, type DemoInterval } from "@/lib/billing-demo";

/** Starts (or restarts) a demo Premium subscription. Users cannot change billing columns, so this uses the service role. */
export async function activateDemoPremium(userId: string, interval: DemoInterval): Promise<boolean> {
  if (!isDemoBilling()) return false;
  const { error } = await createAdminClient()
    .from("profiles")
    .update({
      plan: "premium",
      plan_renews_at: addPeriod(new Date(), interval).toISOString(),
      stripe_subscription_id: demoSubId(interval),
    })
    .eq("id", userId)
    .eq("role", "employer");
  return !error;
}

/** Cancel at the end of the paid period, or undo the cancel. */
export async function setDemoCancel(userId: string, subId: string | null | undefined, cancel: boolean): Promise<boolean> {
  if (!isDemoBilling()) return false;
  const sub = parseDemoSub(subId);
  if (!sub) return false;
  const { error } = await createAdminClient()
    .from("profiles")
    .update({ stripe_subscription_id: demoSubId(sub.interval, cancel) })
    .eq("id", userId);
  return !error;
}

/**
 * Brings a demo subscription up to date: a running one renews itself, a cancelled one lapses to free once
 * its period is over (what Stripe's renewal and cancellation events do in real mode). Returns true if it changed anything.
 */
export async function settleDemoPlan(userId: string, subId: string | null | undefined, renewsAt: string | null | undefined): Promise<boolean> {
  if (!isDemoBilling()) return false;
  const sub = parseDemoSub(subId);
  if (!sub || !renewsAt) return false;
  const due = new Date(renewsAt);
  const settled = settleDemo(sub, due, new Date());
  if (settled.plan === "premium" && settled.renewsAt?.getTime() === due.getTime()) return false;
  const { error } = await createAdminClient()
    .from("profiles")
    .update(
      settled.plan === "free"
        ? { plan: "free", plan_renews_at: null, stripe_subscription_id: null }
        : { plan: "premium", plan_renews_at: settled.renewsAt!.toISOString() },
    )
    .eq("id", userId);
  return !error;
}
