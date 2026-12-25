import type { ApplyStripeEvent } from "../billing/commands";
import { BillingOff, isFounding } from "../billing/model";
import type { SubscriptionLookup } from "../billing/ports";
import type { Clock, IdGen, Logger, Mailer } from "../shared/ports";
import { INVITE_TRIALS, InvalidAdminRequest, NotAdmin, cleanEmail, extendedTrialEnd, inviteMail, type AdminActor } from "./model";
import type { CompWriter, InviteWriter, SubscriptionAdmin } from "./ports";

type IsAdmin = (email: string) => boolean;

function mustBeAdmin(isAdmin: IsAdmin, by: AdminActor) {
  if (!isAdmin(by.email)) throw new NotAdmin();
}

/** Makes a company free for good (the design partner), or puts it back on paying. */
export class SetComped {
  constructor(private readonly d: { isAdmin: IsAdmin; comps: CompWriter; log: Logger }) {}

  async execute(input: { by: AdminActor; orgId: string; comped: boolean }): Promise<void> {
    mustBeAdmin(this.d.isAdmin, input.by);
    await this.d.comps.setComped(input.orgId, input.comped);
    this.d.log.info("admin comp changed", { orgId: input.orgId, comped: input.comped });
  }
}

/**
 * Invites a distiller to sign up, by email from Rob. The invite decides what their
 * company gets when they set it up: free for good, or a longer trial (D-039).
 * Resolves with the invite id.
 */
export class InviteDistillery {
  constructor(private readonly d: { isAdmin: IsAdmin; invites: InviteWriter; mailer: Mailer; ids: IdGen; clock: Clock; appName: string; appUrl: string }) {}

  async execute(input: { by: AdminActor; email: string; comped: boolean; trialDays: number; note: string | null }): Promise<string> {
    mustBeAdmin(this.d.isAdmin, input.by);
    const email = cleanEmail(input.email);
    if (!INVITE_TRIALS.includes(input.trialDays as (typeof INVITE_TRIALS)[number])) throw new InvalidAdminRequest("Pick a trial of 7, 14, 30 or 60 days.");
    const note = input.note?.trim().slice(0, 600) || null;
    const id = `ai_${this.d.ids.next()}`;
    await this.d.invites.add({ id, email, comped: input.comped, trialDays: input.trialDays, note, invitedBy: input.by.email, createdAt: this.d.clock.now(), acceptedAt: null, orgId: null });
    const sent = await this.d.mailer.send(inviteMail({ to: email, appName: this.d.appName, signUpUrl: `${this.d.appUrl}/sign-in`, comped: input.comped, trialDays: input.trialDays, note }));
    if (!sent) throw new InvalidAdminRequest("The invite is saved, but the email didn't go out. Check Resend, then send it again.");
    return id;
  }
}

/** Links a new company to the invite its owner signed up from. */
export class AcceptAdminInvite {
  constructor(private readonly d: { invites: InviteWriter; clock: Clock }) {}

  async execute(input: { inviteId: string; orgId: string }): Promise<void> {
    await this.d.invites.accept(input.inviteId, input.orgId, this.d.clock.now());
  }
}

/** Gives a company in its trial more days before the first charge. */
export class ExtendTrial {
  constructor(private readonly d: { isAdmin: IsAdmin; lookup: SubscriptionLookup; stripe: SubscriptionAdmin | null; apply: ApplyStripeEvent; clock: Clock }) {}

  async execute(input: { by: AdminActor; orgId: string; days: number }): Promise<void> {
    mustBeAdmin(this.d.isAdmin, input.by);
    if (!this.d.stripe) throw new BillingOff();
    const sub = await this.d.lookup.forOrg(input.orgId);
    if (!sub?.stripeSubscriptionId || sub.status !== "trialing" || !sub.trialEnd) throw new InvalidAdminRequest("Only a company in its trial can get more days.");
    const end = extendedTrialEnd(sub.trialEnd, input.days, this.d.clock.now());
    const updated = await this.d.stripe.setTrialEnd(sub.stripeSubscriptionId, end);
    await this.d.apply.execute({ type: "customer.subscription.updated", data: { object: updated } });
  }
}

/** Moves a company to another size (the portal can't, D-038). The new price applies from the next bill. */
export class ChangeSize {
  constructor(private readonly d: { isAdmin: IsAdmin; lookup: SubscriptionLookup; stripe: SubscriptionAdmin | null; apply: ApplyStripeEvent; priceIds: Record<string, string> }) {}

  async execute(input: { by: AdminActor; orgId: string; planId: string }): Promise<void> {
    mustBeAdmin(this.d.isAdmin, input.by);
    if (!this.d.stripe) throw new BillingOff();
    const priceId = this.d.priceIds[input.planId];
    if (!priceId) throw new InvalidAdminRequest("That size has no Stripe price.");
    const sub = await this.d.lookup.forOrg(input.orgId);
    if (!sub?.stripeSubscriptionId || !["trialing", "active", "past_due"].includes(sub.status)) throw new InvalidAdminRequest("Only a company with a live subscription can change size.");
    // A founding price is one of ten places (D-041): changing size keeps the kind of price a company has.
    if (isFounding(sub.plan) !== isFounding(input.planId)) throw new InvalidAdminRequest("Pick a size at the same kind of price: founding stays founding, full stays full.");
    if (sub.plan === input.planId) throw new InvalidAdminRequest("It's already on that size.");
    const updated = await this.d.stripe.changePrice(sub.stripeSubscriptionId, priceId);
    await this.d.apply.execute({ type: "customer.subscription.updated", data: { object: updated } });
  }
}
