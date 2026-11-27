// Cancels TEST-mode OneForAll Premium subscriptions (use before re-running the demo). npm run stripe:reset-test
import Stripe from "stripe";
const key = process.env.STRIPE_SECRET_KEY ?? "";
if (!key.startsWith("sk_test_")) throw new Error("refusing: not a test key");
const stripe = new Stripe(key);
const isOurs = (s: Stripe.Subscription) =>
  s.items.data.some((i) => (i.price.lookup_key ?? "").startsWith("oneforall_premium") || i.price.product === "oneforall_premium");
let n = 0;
// every status that can still charge or turn active; auto-paginates through all pages
for (const status of ["active", "trialing", "past_due", "unpaid", "incomplete", "paused"] as const) {
  for await (const s of stripe.subscriptions.list({ status, limit: 100 })) {
    if (isOurs(s)) {
      await stripe.subscriptions.cancel(s.id);
      n++;
    }
  }
}
console.log(`cancelled ${n} test subscription(s)`);
