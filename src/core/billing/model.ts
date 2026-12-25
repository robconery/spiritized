import type { BillingView } from "./queries";

/** Billing has no keys, or the plan has no price id. The page explains it. */
export class BillingOff extends Error {
  constructor(reason = "Billing isn't set up yet.") {
    super(reason);
  }
}

/** The distillery already pays; a second checkout would bill it twice. */
export class AlreadySubscribed extends Error {
  constructor() {
    super("This distillery already has a subscription. Change it from Billing on the account page.");
  }
}

/** Stripe hasn't finished the checkout: the card failed, or it isn't confirmed yet. */
export class CheckoutNotFinished extends Error {
  constructor() {
    super("The payment didn't go through, or Stripe hasn't confirmed it yet.");
  }
}

/** Every founding place is taken or being paid for right now. */
export class FoundingFull extends Error {
  constructor() {
    super("The last founding place was just taken. You can start at the full price, and nothing was charged.");
  }
}

/** How many paying distilleries get the founding price (D-041). */
export const FOUNDING_SEATS = 10;

export const isFounding = (planId: string) => planId.startsWith("founding-");

/** How long a founding checkout stays open. Stripe's shortest is 30 minutes. */
export const CHECKOUT_MINUTES = 31;
/** How long a place is kept for an open checkout: past its end, so a payment made in the last minute still counts. */
export const HOLD_MINUTES = 45;

/** Founding places: taken by a trial or a paying subscription, or held by a checkout that is still open. */
export type SeatCount = { taken: number; held: number };
export type FoundingOffer = {
  total: number;
  /** Places nobody has taken yet, the number we show. */
  left: number;
  /** True when a new checkout can get one now: the ones left aren't all held by open checkouts. */
  open: boolean;
};

export function foundingOffer(count: SeatCount): FoundingOffer {
  const left = Math.max(0, FOUNDING_SEATS - count.taken);
  return { total: FOUNDING_SEATS, left, open: left - count.held > 0 };
}

/** How long a new distillery tries Proofline before the first charge (D-038). */
export const TRIAL_DAYS = 7;

/** What we keep about a distillery's subscription. One row per company; no row means it hasn't started a trial. */
export type SubscriptionRecord = {
  orgId: string;
  /** The person who entered the card. */
  paidBy: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string | null;
  plan: string;
  status: string;
  currentPeriodEnd: Date | null;
  trialEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

/** A change to apply to the subscription row of one Stripe customer. */
export type SubscriptionSync = {
  customerId: string;
  subscriptionId: string;
  plan: string;
  status: string;
  currentPeriodEnd: Date | null;
  trialEnd: Date | null;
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

/** Stripe sends this three days before a trial ends. We email the owner. */
export const TRIAL_ENDING_EVENT = "customer.subscription.trial_will_end";

/** The plan someone actually has: a lapsed or cancelled subscription drops them to free. */
export function effectivePlan(plan: string, status: string, freePlan: string): string {
  return PAID.has(status) ? plan : freePlan;
}

/** What the account page shows for a subscription row. No row means the free plan. */
export function billingView(record: SubscriptionRecord | null, freePlan: string): BillingView {
  if (!record) return { planId: freePlan, status: "none", renewsAt: null, trialEnd: null, cancelAtPeriodEnd: false, canManage: false };
  return {
    planId: effectivePlan(record.plan, record.status, freePlan),
    status: record.status,
    renewsAt: record.currentPeriodEnd,
    trialEnd: record.status === "trialing" ? record.trialEnd : null,
    cancelAtPeriodEnd: record.cancelAtPeriodEnd,
    canManage: record.stripeSubscriptionId !== null,
  };
}

/**
 * What a company may do, from its subscription (D-038).
 * - sample: the made-up distillery, always open.
 * - comped: free by arrangement (the design partner, Rob's own).
 * - trial / active: paying or trying; everything works.
 * - unpaid: set up but no trial started yet; read-only until the owner starts one.
 * - lapsed: the trial was cancelled or the card failed; read-only, nothing deleted.
 */
export type AccessState = "sample" | "comped" | "trial" | "active" | "unpaid" | "lapsed";
export type Access = { state: AccessState; writable: boolean; trialEnd: Date | null; daysLeft: number | null };

const DAY = 86_400_000;

export function accessFor(org: { sample: boolean; comped: boolean }, sub: SubscriptionRecord | null, now: Date): Access {
  if (org.sample) return { state: "sample", writable: true, trialEnd: null, daysLeft: null };
  if (org.comped) return { state: "comped", writable: true, trialEnd: null, daysLeft: null };
  if (!sub || !sub.stripeSubscriptionId || sub.status === "none" || sub.status === "incomplete") {
    return { state: "unpaid", writable: false, trialEnd: null, daysLeft: null };
  }
  if (sub.status === "trialing") {
    const end = sub.trialEnd;
    const daysLeft = end ? Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY)) : null;
    return { state: "trial", writable: true, trialEnd: end, daysLeft };
  }
  if (PAID.has(sub.status)) return { state: "active", writable: true, trialEnd: null, daysLeft: null };
  return { state: "lapsed", writable: false, trialEnd: null, daysLeft: null };
}

type StripeSubscription = {
  id?: string;
  customer?: string | { id: string };
  status?: string;
  cancel_at_period_end?: boolean;
  current_period_end?: number;
  trial_end?: number | null;
  items?: { data?: { price?: { id?: string }; current_period_end?: number }[] };
};

/** The Stripe customer id on a subscription object, however it arrived. */
export function customerOf(obj: Record<string, unknown>): string | null {
  const c = (obj as StripeSubscription).customer;
  return (typeof c === "string" ? c : c?.id) ?? null;
}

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
  const customerId = customerOf(event.data.object);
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
    trialEnd: sub.trial_end ? new Date(sub.trial_end * 1000) : null,
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
  };
}

/** The reminder an owner gets three days before the trial ends and the card is charged. */
export function trialEndingMail(input: { to: string; name: string; company: string; appName: string; trialEnd: Date; price: string; founding: boolean; accountUrl: string }) {
  const terms = input.founding ? ", at your founding price" : "";
  const day = input.trialEnd.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "Pacific/Honolulu" });
  const hi = input.name ? `Hi ${input.name},` : "Hi,";
  const subject = `Your ${input.appName} trial for ${input.company} ends ${day}`;
  const text = [
    hi,
    "",
    `Your ${input.appName} trial for ${input.company} ends on ${day}. Your card will be charged ${input.price} a month from then${terms}.`,
    "",
    `Nothing to do if you're staying. To change your plan or cancel, open Billing: ${input.accountUrl}`,
    "",
    `Rob, ${input.appName}`,
  ].join("\n");
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<p>${esc(hi)}</p><p>Your ${esc(input.appName)} trial for <b>${esc(input.company)}</b> ends on <b>${esc(day)}</b>. Your card will be charged ${esc(input.price)} a month from then${terms}.</p><p>Nothing to do if you're staying. To change your plan or cancel, open <a href="${esc(input.accountUrl)}">Billing</a>.</p><p>Rob, ${esc(input.appName)}</p>`;
  return { to: input.to, subject, text, html };
}
