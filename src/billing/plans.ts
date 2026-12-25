/**
 * The plans, in one place. The landing page, the account page and checkout read from here.
 *
 * One subscription per distillery. Every plan unlocks the whole product; the plan
 * only sets the price, by annual proof gallons produced (D-002). The first ten paying
 * distilleries take a founding place and pay half, locked for three years; everyone
 * after them pays the full price of the same size (D-041).
 *
 * To turn a plan on in Stripe:
 *   1. Make a product and a recurring monthly price in Stripe and copy its price id (price_...).
 *   2. Put it in the secret named by `priceEnv` (cloudflare.config.ts and .dev.vars).
 *
 * The first plan is the one everyone has before they pay (the sample distillery and a real one to set up).
 */
export type PlanId = (typeof PLANS)[number]["id"];

export type PriceEnv =
  | "STRIPE_PRICE_FOUNDING_1"
  | "STRIPE_PRICE_FOUNDING_2"
  | "STRIPE_PRICE_FOUNDING_3"
  | "STRIPE_PRICE_FOUNDING_4"
  | "STRIPE_PRICE_FULL_1"
  | "STRIPE_PRICE_FULL_2"
  | "STRIPE_PRICE_FULL_3"
  | "STRIPE_PRICE_FULL_4";

export type Plan = {
  id: string;
  name: string;
  /** Who the tier is for, in proof gallons a year. */
  size: string;
  price: string;
  period: string;
  features: readonly string[];
  /** Name of the secret that holds this plan's Stripe price id. Free plans have none. */
  priceEnv?: PriceEnv;
};

/** What every founding plan includes. The tiers differ only by price. */
export const FOUNDING_FEATURES = [
  "Every feature, unlimited users",
  "Your last filed reports reproduced first",
  "Cutover done with Rob",
  "Price locked for three years",
  "Free bookkeeper seat",
  "Barrel labels on day one",
] as const;

/** What every plan at the full price includes. */
export const FULL_FEATURES = ["Every feature, unlimited users", "Your last filed reports reproduced first", "Free bookkeeper seat", "Barrel labels on day one"] as const;

/** How long a founding price stays locked. */
export const FOUNDING_LOCK_YEARS = 3;

export const PLANS = [
  {
    id: "free",
    name: "Trial",
    size: "Before you pay",
    price: "$0",
    period: "while you set up",
    features: ["The sample distillery", "Set up your own distillery", "Invite your team"],
  },
  {
    id: "founding-1",
    name: "Founding",
    size: "Under 5,000 PG a year",
    price: "$75",
    period: "per month",
    features: FOUNDING_FEATURES,
    priceEnv: "STRIPE_PRICE_FOUNDING_1",
  },
  {
    id: "founding-2",
    name: "Founding",
    size: "5,000 to 25,000 PG a year",
    price: "$150",
    period: "per month",
    features: FOUNDING_FEATURES,
    priceEnv: "STRIPE_PRICE_FOUNDING_2",
  },
  {
    id: "founding-3",
    name: "Founding",
    size: "25,000 to 100,000 PG a year",
    price: "$250",
    period: "per month",
    features: FOUNDING_FEATURES,
    priceEnv: "STRIPE_PRICE_FOUNDING_3",
  },
  {
    id: "founding-4",
    name: "Founding",
    size: "Over 100,000 PG a year",
    price: "$400",
    period: "per month",
    features: FOUNDING_FEATURES,
    priceEnv: "STRIPE_PRICE_FOUNDING_4",
  },
  {
    id: "full-1",
    name: "Full price",
    size: "Under 5,000 PG a year",
    price: "$150",
    period: "per month",
    features: FULL_FEATURES,
    priceEnv: "STRIPE_PRICE_FULL_1",
  },
  {
    id: "full-2",
    name: "Full price",
    size: "5,000 to 25,000 PG a year",
    price: "$300",
    period: "per month",
    features: FULL_FEATURES,
    priceEnv: "STRIPE_PRICE_FULL_2",
  },
  {
    id: "full-3",
    name: "Full price",
    size: "25,000 to 100,000 PG a year",
    price: "$500",
    period: "per month",
    features: FULL_FEATURES,
    priceEnv: "STRIPE_PRICE_FULL_3",
  },
  {
    id: "full-4",
    name: "Full price",
    size: "Over 100,000 PG a year",
    price: "$800",
    period: "per month",
    features: FULL_FEATURES,
    priceEnv: "STRIPE_PRICE_FULL_4",
  },
] as const satisfies readonly Plan[];

export const FREE_PLAN: Plan = PLANS[0];

/** The founding price of each size, smallest first. */
export const FOUNDING_PLANS: readonly Plan[] = PLANS.filter((p) => p.id.startsWith("founding-"));

/** The full price of each size, in the same order. */
export const FULL_PLANS: readonly Plan[] = PLANS.filter((p) => p.id.startsWith("full-"));

export function planById(id: string): Plan {
  return PLANS.find((p) => p.id === id) ?? FREE_PLAN;
}

/** The date a founding price lock ends, from the day the subscription started. */
export function lockEndsAt(startedAt: Date): Date {
  const end = new Date(startedAt);
  end.setUTCFullYear(end.getUTCFullYear() + FOUNDING_LOCK_YEARS);
  return end;
}
