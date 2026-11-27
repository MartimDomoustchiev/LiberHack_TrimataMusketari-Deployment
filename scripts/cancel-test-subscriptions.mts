// Cancels TEST-mode OneForAll Premium subscriptions (use before re-running the demo). npm run stripe:reset-test
import Stripe from "stripe";
const key = process.env.STRIPE_SECRET_KEY ?? "";
if (!key.startsWith("sk_test_")) throw new Error("refusing: not a test key");
const stripe = new Stripe(key);
const subs = await stripe.subscriptions.list({ status: "active", limit: 100, expand: ["data.items.data.price"] });
let n = 0;
for (const s of subs.data) if (s.items.data.some((i) => (i.price.lookup_key ?? "").startsWith("oneforall_premium"))) { await stripe.subscriptions.cancel(s.id); n++; }
console.log(`cancelled ${n} test subscription(s)`);
