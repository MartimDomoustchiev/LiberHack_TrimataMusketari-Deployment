import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { applySubscription, getStripe } from "@/lib/stripe";

/**
 * Keeps plans in sync with Stripe (renewals, failed payments, cancellations).
 * Configure in Stripe → Developers → Webhooks: endpoint /api/stripe/webhook with events
 * checkout.session.completed and customer.subscription.created / updated / deleted.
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

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode === "subscription" && session.subscription && session.client_reference_id) {
        const subId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
        await applySubscription(await stripe.subscriptions.retrieve(subId), session.client_reference_id);
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await applySubscription(event.data.object);
      break;
  }
  return NextResponse.json({ received: true });
}
