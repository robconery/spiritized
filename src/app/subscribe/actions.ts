"use server";

import { wire } from "@/wiring";
import { requireMember } from "../lib/company";
import { origin } from "../lib/session";

/** Opens Stripe's embedded checkout for the chosen size, with the free trial (D-038). Resolves with the client secret. */
export async function startTrialAction(planId: string): Promise<string> {
  const m = await requireMember();
  return wire().startCheckout.execute({
    who: m.who,
    company: m.org.name,
    email: m.user.email,
    name: m.user.name ?? "",
    planId,
    origin: await origin(),
  });
}
