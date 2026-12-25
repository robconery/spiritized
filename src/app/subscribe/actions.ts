"use server";

import { AlreadySubscribed, BillingOff, FoundingFull } from "@/core/billing/model";
import { wire } from "@/wiring";
import { requireMember } from "../lib/company";
import { origin } from "../lib/session";

export type CheckoutStart = { ok: true; clientSecret: string } | { ok: false; message: string };

/**
 * Opens Stripe's embedded checkout for the chosen size, with the free trial (D-038).
 * A founding price holds one of the ten places first; when the last one has just gone,
 * the message says so and nothing is charged (D-041).
 */
export async function startTrialAction(planId: string): Promise<CheckoutStart> {
  const m = await requireMember();
  const app = wire();
  // A longer trial from Rob's invite, if this company came from one (D-039).
  const invite = await app.adminInviteFor(m.org.id);
  try {
    const clientSecret = await app.startCheckout.execute({
      who: m.who,
      company: m.org.name,
      email: m.user.email,
      name: m.user.name ?? "",
      planId,
      origin: await origin(),
      trialDays: invite?.trialDays,
    });
    return { ok: true, clientSecret };
  } catch (err) {
    if (err instanceof FoundingFull || err instanceof AlreadySubscribed || err instanceof BillingOff) return { ok: false, message: err.message };
    throw err;
  }
}
