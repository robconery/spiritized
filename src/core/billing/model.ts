import type { BillingView } from "./queries";

/** Billing has no keys, or the plan has no price id. The account page explains it. */
export class BillingOff extends Error {
  constructor(reason = "Billing isn't set up yet.") {
    super(reason);
  }
}

/** What we keep about a user's subscription. No row means the free plan. */
export type SubscriptionRecord = {
  userId: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string | null;
  plan: string;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

/** A change to apply to the subscription row of one Stripe customer. */
export type SubscriptionSync = {
  customerId: string;
  subscriptionId: string;
  plan: string;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

/** The parts of a Stripe event we read. Stripe sends much more. */
export type StripeEvent = {
  type: string;
  data: { object: Record<string, unknown> };
};

/** Stripe statuses that still give the customer what they paid for. */
const PAID = new Set(["active", "trialing", "past_due"]);

export const SUBSCRIPTION_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);

/** The plan someone actually has: a lapsed or cancelled subscription drops them to free. */
export function effectivePlan(plan: string, status: string, freePlan: string): string {
  return PAID.has(status) ? plan : freePlan;
}

/** What the account page shows for a subscription row. No row means the free plan. */
export function billingView(record: SubscriptionRecord | null, freePlan: string): BillingView {
  if (!record) return { planId: freePlan, status: "none", renewsAt: null, cancelAtPeriodEnd: false, canManage: false };
  return {
    planId: effectivePlan(record.plan, record.status, freePlan),
    status: record.status,
    renewsAt: record.currentPeriodEnd,
    cancelAtPeriodEnd: record.cancelAtPeriodEnd,
    canManage: record.stripeSubscriptionId !== null,
  };
}

type StripeSubscription = {
  id?: string;
  customer?: string | { id: string };
  status?: string;
  cancel_at_period_end?: boolean;
  current_period_end?: number;
  items?: { data?: { price?: { id?: string }; current_period_end?: number }[] };
};

/**
 * Turns a Stripe subscription event into a change for our records, or null when
 * the event is not one we act on. `planForPrice` maps a Stripe price id to a plan id.
 */
export function syncFromEvent(
  event: StripeEvent,
  planForPrice: (priceId: string) => string | null,
  freePlan: string,
): SubscriptionSync | null {
  if (!SUBSCRIPTION_EVENTS.has(event.type)) return null;
  const sub = event.data.object as StripeSubscription;
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  if (!sub.id || !customerId) return null;

  const item = sub.items?.data?.[0];
  const status = event.type === "customer.subscription.deleted" ? "canceled" : (sub.status ?? "incomplete");
  const plan = (item?.price?.id && planForPrice(item.price.id)) || freePlan;
  // Newer API versions put the period end on the item, older ones on the subscription.
  const end = item?.current_period_end ?? sub.current_period_end;

  return {
    customerId,
    subscriptionId: sub.id,
    plan: effectivePlan(plan, status, freePlan),
    status,
    currentPeriodEnd: end ? new Date(end * 1000) : null,
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
  };
}
