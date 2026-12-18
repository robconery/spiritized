import type { AdminInvite } from "./model";

/** Turns a company's free status on or off. */
export interface CompWriter {
  setComped(orgId: string, comped: boolean): Promise<void>;
}

/** Writes admin invites. */
export interface InviteWriter {
  add(invite: AdminInvite): Promise<void>;
  /** Marks an invite used by the company it led to. */
  accept(id: string, orgId: string, at: Date): Promise<void>;
}

/** Reads admin invites. */
export interface InviteLookup {
  /** The newest unused invite for an address, if any. */
  openFor(email: string): Promise<AdminInvite | null>;
  /** The invite a company came from, if any. */
  forOrg(orgId: string): Promise<AdminInvite | null>;
}

/** Changes Rob makes to a subscription in Stripe. Each resolves with Stripe's updated subscription object. */
export interface SubscriptionAdmin {
  setTrialEnd(subscriptionId: string, end: Date): Promise<Record<string, unknown>>;
  changePrice(subscriptionId: string, priceId: string): Promise<Record<string, unknown>>;
}
