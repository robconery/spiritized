import type { Logger } from "../shared/ports";
import { BillingOff, syncFromEvent, type StripeEvent } from "./model";
import type { BillingPortal, Checkout, SubscriptionLookup, SubscriptionWriter } from "./ports";

/** Plan id -> Stripe price id, for plans that have one configured. */
type PriceIds = Record<string, string>;

/** Sends someone to Stripe Checkout for a plan. Makes their Stripe customer the first time. Resolves with the checkout URL. */
export class StartCheckout {
  /** `gateway` is null when Stripe keys are missing. */
  constructor(private readonly d: { lookup: SubscriptionLookup; subscriptions: SubscriptionWriter; gateway: Checkout | null; priceIds: PriceIds }) {}

  async execute(input: { userId: string; email: string; name: string; planId: string; origin: string }): Promise<string> {
    const { gateway, lookup, subscriptions, priceIds } = this.d;
    if (!gateway) throw new BillingOff();
    const priceId = priceIds[input.planId];
    if (!priceId) throw new BillingOff(`The ${input.planId} plan has no Stripe price yet.`);

    let customerId = (await lookup.forUser(input.userId))?.stripeCustomerId;
    if (!customerId) {
      customerId = await gateway.createCustomer({ userId: input.userId, email: input.email, name: input.name });
      await subscriptions.link(input.userId, customerId);
    }
    return gateway.checkoutUrl({
      customerId,
      userId: input.userId,
      priceId,
      successUrl: `${input.origin}/account?checkout=done`,
      cancelUrl: `${input.origin}/account`,
    });
  }
}

/** Sends a paying customer to Stripe's portal to change card, plan or cancel. Resolves with the portal URL. */
export class OpenBillingPortal {
  constructor(private readonly d: { lookup: SubscriptionLookup; gateway: BillingPortal | null }) {}

  async execute(input: { userId: string; origin: string }): Promise<string> {
    if (!this.d.gateway) throw new BillingOff();
    const record = await this.d.lookup.forUser(input.userId);
    if (!record) throw new BillingOff("There's no billing account yet. Pick a plan first.");
    return this.d.gateway.portalUrl({ customerId: record.stripeCustomerId, returnUrl: `${input.origin}/account` });
  }
}

/** Applies a verified Stripe webhook event. Events we do not act on are skipped. */
export class ApplyStripeEvent {
  constructor(
    private readonly d: { lookup: SubscriptionLookup; subscriptions: SubscriptionWriter; priceIds: PriceIds; freePlan: string; log: Logger },
  ) {}

  async execute(event: StripeEvent): Promise<void> {
    const planFor = (priceId: string) => Object.entries(this.d.priceIds).find(([, p]) => p === priceId)?.[0] ?? null;
    const change = syncFromEvent(event, planFor, this.d.freePlan);
    if (!change) return;
    if (!(await this.d.lookup.userIdForCustomer(change.customerId))) {
      this.d.log.warn("stripe event for a customer we don't know", { type: event.type });
      return;
    }
    await this.d.subscriptions.sync(change);
  }
}
