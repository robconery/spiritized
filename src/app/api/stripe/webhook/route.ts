import type { StripeEvent } from "@/core/billing/model";
import { wire } from "@/wiring";

/**
 * Stripe calls this when a subscription starts, changes or ends. The signature is
 * checked against the raw body before anything is read. Add this URL in the Stripe
 * dashboard (Developers -> Webhooks) with the customer.subscription.* events.
 */
export async function POST(req: Request) {
  const app = wire();
  const body = await req.text();
  if (!(await app.verifyStripeSignature(body, req.headers.get("stripe-signature")))) {
    return new Response("Invalid signature", { status: 400 });
  }
  await app.applyStripeEvent.execute(JSON.parse(body) as StripeEvent);
  return Response.json({ received: true });
}
