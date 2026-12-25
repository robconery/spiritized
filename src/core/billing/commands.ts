import type { Actor } from "../floor/commands";
import type { Clock, Logger, Mailer } from "../shared/ports";
import { must } from "../tenancy/model";
import { AlreadySubscribed, BillingOff, CHECKOUT_MINUTES, CheckoutNotFinished, FOUNDING_SEATS, FoundingFull, HOLD_MINUTES, TRIAL_DAYS, TRIAL_ENDING_EVENT, customerOf, isFounding, syncFromEvent, trialEndingMail, type StripeEvent, type SubscriptionRecord } from "./model";
import type { BillingContacts, BillingPortal, Checkout, FoundingSeats, SeatHolds, SubscriptionLookup, SubscriptionWriter } from "./ports";

/** Plan id -> Stripe price id, for plans that have one configured. */
type PriceIds = Record<string, string>;

const minutesAfter = (at: Date, minutes: number) => new Date(at.getTime() + minutes * 60_000);

const PAYING = new Set(["trialing", "active", "past_due"]);

/**
 * Opens an embedded checkout for a company: the owner picks a size, enters a card,
 * and the subscription starts with a free trial (D-038). Makes the company's Stripe
 * customer the first time. A founding price first holds one of the ten places; with none
 * free it refuses (D-041). Resolves with the client secret the browser mounts.
 */
export class StartCheckout {
  /** `gateway` is null when Stripe keys are missing. */
  constructor(private readonly d: { lookup: SubscriptionLookup; subscriptions: SubscriptionWriter; gateway: Checkout | null; priceIds: PriceIds; seats: FoundingSeats; holds: SeatHolds; clock: Clock }) {}

  /** `trialDays` comes from an admin invite (D-039); otherwise the standard trial. */
  async execute(input: { who: Actor; company: string; email: string; name: string; planId: string; origin: string; trialDays?: number }): Promise<string> {
    const { gateway, lookup, priceIds } = this.d;
    must(input.who, "billing");
    if (!gateway) throw new BillingOff();
    const priceId = priceIds[input.planId];
    if (!priceId) throw new BillingOff(`The ${input.planId} plan has no Stripe price yet.`);

    const existing = await lookup.forOrg(input.who.orgId);
    if (existing && PAYING.has(existing.status)) throw new AlreadySubscribed();
    const founding = isFounding(input.planId);
    const now = this.d.clock.now();
    // An earlier checkout of theirs may still be open on the same place, so only a new hold is let go on failure.
    const alreadyHeld = founding && (await this.d.seats.heldBy(input.who.orgId, now));
    if (founding) await this.holdSeat(input.who.orgId, now);
    try {
      return await this.open(input, gateway, priceId, existing, founding ? minutesAfter(now, CHECKOUT_MINUTES) : null);
    } catch (err) {
      if (founding && !alreadyHeld) await this.d.holds.release(input.who.orgId);
      throw err;
    }
  }

  private async holdSeat(orgId: string, now: Date) {
    await this.d.holds.hold({ orgId, now, until: minutesAfter(now, HOLD_MINUTES), seats: FOUNDING_SEATS });
    if (!(await this.d.seats.heldBy(orgId, now))) throw new FoundingFull();
  }

  private async open(input: Parameters<StartCheckout["execute"]>[0], gateway: Checkout, priceId: string, existing: SubscriptionRecord | null, expiresAt: Date | null) {
    const { subscriptions } = this.d;
    let customerId = existing?.stripeCustomerId;
    if (!customerId) {
      customerId = await gateway.createCustomer({ orgId: input.who.orgId, company: input.company, email: input.email, name: input.name });
      await subscriptions.link({ orgId: input.who.orgId, paidBy: input.who.userId, customerId });
    }
    // A company that already used its trial (cancelled, then came back) pays from day one.
    const trialDays = existing?.stripeSubscriptionId ? 0 : (input.trialDays ?? TRIAL_DAYS);
    return gateway.embeddedCheckout({
      customerId,
      orgId: input.who.orgId,
      userId: input.who.userId,
      priceId,
      trialDays,
      returnUrl: `${input.origin}/subscribe/return?session_id={CHECKOUT_SESSION_ID}`,
      expiresAt,
    });
  }
}

/** Sends an owner to Stripe's portal to change card, plan or cancel. Resolves with the portal URL. */
export class OpenBillingPortal {
  constructor(private readonly d: { lookup: SubscriptionLookup; gateway: BillingPortal | null }) {}

  async execute(input: { who: Actor; origin: string }): Promise<string> {
    must(input.who, "billing");
    if (!this.d.gateway) throw new BillingOff();
    const record = await this.d.lookup.forOrg(input.who.orgId);
    if (!record) throw new BillingOff("There's no billing account yet. Start your trial first.");
    return this.d.gateway.portalUrl({ customerId: record.stripeCustomerId, returnUrl: `${input.origin}/account` });
  }
}

/**
 * Applies a verified Stripe webhook event: subscription changes update the company's
 * row; a trial about to end emails the owner. Events we do not act on are skipped.
 */
export class ApplyStripeEvent {
  constructor(
    private readonly d: {
      lookup: SubscriptionLookup;
      subscriptions: SubscriptionWriter;
      priceIds: PriceIds;
      freePlan: string;
      log: Logger;
      contacts: BillingContacts;
      mailer: Mailer;
      appName: string;
      appUrl: string;
      /** "$75", from the plan list. */
      priceLabel: (planId: string) => string | null;
    },
  ) {}

  private planFor = (priceId: string) => Object.entries(this.d.priceIds).find(([, p]) => p === priceId)?.[0] ?? null;

  async execute(event: StripeEvent): Promise<void> {
    if (event.type === TRIAL_ENDING_EVENT) return this.remind(event);
    const change = syncFromEvent(event, this.planFor, this.d.freePlan);
    if (!change) return;
    if (!(await this.d.lookup.orgIdForCustomer(change.customerId))) {
      this.d.log.warn("stripe event for a customer we don't know", { type: event.type });
      return;
    }
    await this.d.subscriptions.sync(change);
  }

  private async remind(event: StripeEvent) {
    const customerId = customerOf(event.data.object);
    const orgId = customerId ? await this.d.lookup.orgIdForCustomer(customerId) : null;
    const sub = syncFromEvent({ ...event, type: "customer.subscription.updated" }, this.planFor, this.d.freePlan);
    if (!orgId || !sub?.trialEnd) return;
    const owner = await this.d.contacts.ownerOf(orgId);
    if (!owner) return;
    const price = this.d.priceLabel(sub.plan) ?? "your plan's price";
    const sent = await this.d.mailer.send(
      trialEndingMail({ to: owner.email, name: owner.name, company: owner.company, appName: this.d.appName, trialEnd: sub.trialEnd, price, founding: isFounding(sub.plan), accountUrl: `${this.d.appUrl}/account` }),
    );
    if (!sent) this.d.log.warn("trial reminder not sent", { orgId });
  }
}

/**
 * Records the subscription a finished embedded checkout made, straight away, so the
 * owner lands in a working app without waiting for the webhook. The webhook later
 * applies the same change again, which is harmless.
 */
export class ConfirmCheckout {
  constructor(private readonly d: { gateway: Checkout | null; apply: ApplyStripeEvent }) {}

  async execute(input: { sessionId: string }): Promise<void> {
    if (!this.d.gateway || !/^cs_[A-Za-z0-9_]+$/.test(input.sessionId)) throw new CheckoutNotFinished();
    const sub = await this.d.gateway.checkoutSubscription(input.sessionId);
    if (!sub) throw new CheckoutNotFinished();
    await this.d.apply.execute({ type: "customer.subscription.updated", data: { object: sub } });
  }
}
