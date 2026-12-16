import type { SubscriptionRecord, SubscriptionSync } from "./model";

/** What a command needs to know about a subscription before it acts. Reads only. */
export interface SubscriptionLookup {
  forUser(userId: string): Promise<SubscriptionRecord | null>;
  /** The user a Stripe customer belongs to, or null when we have never linked one. */
  userIdForCustomer(customerId: string): Promise<string | null>;
}

/** Changes to our subscription rows. Writes only. */
export interface SubscriptionWriter {
  /** Remembers which Stripe customer belongs to a user, before they pay. */
  link(userId: string, customerId: string): Promise<void>;
  /** Applies a change from Stripe to the row of that customer. */
  sync(change: SubscriptionSync): Promise<void>;
}

/** Starts a purchase with Stripe, or whatever takes payments. */
export interface Checkout {
  createCustomer(input: { userId: string; email: string; name: string }): Promise<string>;
  checkoutUrl(input: { customerId: string; userId: string; priceId: string; successUrl: string; cancelUrl: string }): Promise<string>;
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
export type PaymentGateway = Checkout & BillingPortal & Cancellation;
