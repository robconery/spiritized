import type { SubscriptionAdmin } from "../admin/ports";
import type { SubscriptionRecord, SubscriptionSync } from "./model";

/** What a command needs to know about a subscription before it acts. Reads only. */
export interface SubscriptionLookup {
  forOrg(orgId: string): Promise<SubscriptionRecord | null>;
  /** The company a Stripe customer belongs to, or null when we have never linked one. */
  orgIdForCustomer(customerId: string): Promise<string | null>;
  /** Every subscription a person entered a card for. */
  paidBy(userId: string): Promise<SubscriptionRecord[]>;
}

/** Changes to our subscription rows. Writes only. */
export interface SubscriptionWriter {
  /** Remembers which Stripe customer belongs to a company, before it pays. */
  link(input: { orgId: string; paidBy: string; customerId: string }): Promise<void>;
  /** Applies a change from Stripe to the row of that customer. */
  sync(change: SubscriptionSync): Promise<void>;
}

/** Who to write to about a company's billing: its owner. */
export interface BillingContacts {
  ownerOf(orgId: string): Promise<{ email: string; name: string; company: string } | null>;
}

/** Starts a purchase with Stripe, or whatever takes payments. */
export interface Checkout {
  createCustomer(input: { orgId: string; company: string; email: string; name: string }): Promise<string>;
  /** An embedded checkout for one plan with a free trial. Resolves with the client secret the browser mounts. */
  embeddedCheckout(input: { customerId: string; orgId: string; userId: string; priceId: string; trialDays: number; returnUrl: string }): Promise<string>;
  /** The subscription a finished checkout made, as Stripe's object, or null while it is still open. */
  checkoutSubscription(sessionId: string): Promise<Record<string, unknown> | null>;
}

/** Where a paying customer changes their card or plan. */
export interface BillingPortal {
  portalUrl(input: { customerId: string; returnUrl: string }): Promise<string>;
}

/** Ends a subscription straight away. */
export interface Cancellation {
  cancelNow(subscriptionId: string): Promise<void>;
}

/** Everything the payments adapter offers. Commands ask for the one part they use. */
export type PaymentGateway = Checkout & BillingPortal & Cancellation & SubscriptionAdmin;
