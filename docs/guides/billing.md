# Billing with Stripe

Proofline bills each distillery, not each person (D-038). A new distillery picks its size on `/subscribe` and enters a card in Stripe's embedded checkout; a 7-day trial starts and the first charge comes on day 8. The owner manages the card or cancels in the Stripe customer portal (Billing on the account page), and a signed webhook keeps the company's plan current. Without an active trial or plan the company is read-only. Secrets: `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_FOUNDING_1` to `_4`, `STRIPE_PRICE_FULL_1` to `_4` (the price after the ten founding places are taken, D-041), and `ADMIN_EMAILS` (companies these people set up are free). The webhook needs `customer.subscription.created`, `.updated`, `.deleted` and `.trial_will_end`.

Until Stripe keys are set, the account page says billing isn't set up yet and everyone is on Free.

## Set it up locally

1. In the [Stripe dashboard](https://dashboard.stripe.com/test/products), make a product called Pro with a monthly recurring price. Copy the price ID (`price_...`).
2. Copy your [secret key](https://dashboard.stripe.com/test/apikeys) (`sk_test_...`).
3. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run:
   ```bash
   stripe listen --forward-to localhost:5173/api/stripe/webhook
   ```
   It prints a webhook signing secret (`whsec_...`). Leave it running.
4. In `.dev.vars`, set:
   ```
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   STRIPE_PRICE_FOUNDING_1=price_...   # under 5,000 PG a year
   STRIPE_PRICE_FOUNDING_2=price_...
   STRIPE_PRICE_FOUNDING_3=price_...
   STRIPE_PRICE_FOUNDING_4=price_...
   ```
5. In Stripe, turn on the [customer portal](https://dashboard.stripe.com/test/settings/billing/portal) so people can change their card or cancel.
6. Restart `bun run dev`, open the account page and click **Upgrade to Pro**. Pay with the test card `4242 4242 4242 4242`, any future date and any CVC.

After checkout, Stripe calls the webhook and the account page shows Pro.

## How it works

```mermaid
sequenceDiagram
  participant U as Person
  participant A as Your app
  participant S as Stripe
  U->>A: Upgrade to Pro
  A->>S: Create checkout session
  S-->>U: Checkout page
  U->>S: Pays
  S->>A: Webhook: customer.subscription.created
  A->>A: Save plan and status
  U->>A: Account page shows Pro
```

- Plans are defined in `src/billing/plans.ts`. The first plan is the one everyone has before they pay.
- The `subscription` table holds one row per user who has ever reached Stripe. No row means the free plan.
- The webhook at `src/app/api/stripe/webhook/route.ts` checks Stripe's signature before it trusts anything, then applies `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`.
- Deleting an account cancels its live subscription first, so nobody is billed for an account that no longer exists.

## Add another plan

1. Make the product and recurring price in Stripe and copy the price ID.
2. Add a secret for it, for example `STRIPE_PRICE_TEAM`, in `cloudflare.config.ts` and `.dev.vars`.
3. Add the secret's name to the `priceEnv` type in `src/billing/plans.ts`, then add the plan to `PLANS` with `priceEnv: "STRIPE_PRICE_TEAM"`.
4. Restart `bun run dev`.

## In production

1. Switch to live mode in Stripe and make the same product and price there.
2. Set the live values:
   ```bash
   bunx wrangler secret put STRIPE_SECRET_KEY --name <your-app-name>
   for n in 1 2 3 4; do bunx wrangler secret put STRIPE_PRICE_FOUNDING_$n --name <your-app-name>; done
   ```
3. In Stripe, go to **Developers**, then **Webhooks**, and add an endpoint at `https://your-domain.com/api/stripe/webhook` with the events `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`.
4. Put that endpoint's signing secret in production: `bunx wrangler secret put STRIPE_WEBHOOK_SECRET --name <your-app-name>`.
5. Turn on the customer portal in live mode too.
