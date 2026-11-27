import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { getStripe, syncCustomer, syncSubscription, userIdForCustomer } from "@/lib/stripe";

/**
 * Keeps plans in sync with Stripe (renewals, failed payments, cancellations).
 * Configure in Stripe → Developers → Webhooks: endpoint /api/stripe/webhook with events
 * checkout.session.completed and customer.subscription.created / updated / deleted.
 * Answers 500 when the plan could not be saved, so Stripe retries the event later.
 */
export async function POST(request: NextRequest) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return NextResponse.json({ error: "webhook not configured" }, { status: 501 });

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        if (session.mode === "subscription" && session.customer) {
          const customerId = typeof session.customer === "string" ? session.customer : session.customer.id;
          const uid = await userIdForCustomer(stripe, customerId, session.client_reference_id);
          if (uid) {
            const result = await syncCustomer(stripe, customerId, uid);
            if (!result.ok) throw new Error(result.error);
          }
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        // the event may be old: always read the current state from Stripe
        const result = await syncSubscription(stripe, event.data.object);
        if (result && !result.ok) throw new Error(result.error);
        break;
      }
    }
  } catch (err) {
    console.error(`stripe webhook ${event.type} failed`, err);
    return NextResponse.json({ error: "could not save" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
