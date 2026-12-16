/**
 * Your plans, in one place. The account page and checkout read from here.
 *
 * To add a paid plan:
 *   1. Make a product and a recurring price in Stripe and copy its price id (price_...).
 *   2. Add a secret for it in cloudflare.config.ts and .dev.vars (like STRIPE_PRICE_PRO).
 *   3. Add an entry below with `priceEnv` set to that secret's name.
 *
 * The first plan is the one everyone has before they pay.
 */
export type PlanId = (typeof PLANS)[number]["id"];

export type Plan = {
  id: string;
  name: string;
  price: string;
  period: string;
  features: readonly string[];
  /** Name of the secret that holds this plan's Stripe price id. Free plans have none. */
  priceEnv?: "STRIPE_PRICE_PRO";
};

export const PLANS = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    period: "forever",
    features: ["Everything you need to try it", "Email sign-in", "Community support"],
  },
  {
    id: "pro",
    name: "Pro",
    price: "$12",
    period: "per month",
    features: ["Everything in Free", "The features people pay for", "Priority email support"],
    priceEnv: "STRIPE_PRICE_PRO",
  },
] as const satisfies readonly Plan[];

export const FREE_PLAN: Plan = PLANS[0];

export function planById(id: string): Plan {
  return PLANS.find((p) => p.id === id) ?? FREE_PLAN;
}
