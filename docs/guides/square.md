# Square: tasting-room sales

Connects a distillery's Square account so bottles and pours sold at the till come off the tasting room's stock. Proofline only reads from Square. It never charges, refunds or edits anything there.

Until the four secrets below are set, the Connections page says Square is waiting to be turned on, and nothing else changes.

| Secret | What it is |
| --- | --- |
| `SQUARE_ENV` | `sandbox` or `production` |
| `SQUARE_APP_ID` | The application ID (sandbox IDs start with `sandbox-`) |
| `SQUARE_APP_SECRET` | The application secret from the OAuth page |
| `SQUARE_WEBHOOK_SIGNATURE_KEY` | The signature key of the webhook subscription |

Each company's Square tokens are sealed with `AI_KEY_SECRET`. Changing it later means every company connects again.

One Square app serves every distillery. You make it once; each owner then presses Connect Square in Proofline.

## 1. Make the app

1. Sign in at [developer.squareup.com/apps](https://developer.squareup.com/apps) with the Square account that should own the app. A free account is fine.
2. Choose **Create an application** and name it Proofline. Owners see this name when they allow access.
3. Open the app. The switch at the top moves between **Sandbox** and **Production**. Each has its own ID, secret, redirect URL and webhook, so do steps 2 and 3 below once for each.

## 2. Set the redirect URL

Open **OAuth** in the app's menu, set the redirect URL and save:

| Environment | Redirect URL |
| --- | --- |
| Production | `https://proofline.tools/api/square/callback` |
| Sandbox, on your machine | `http://localhost:5173/api/square/callback` |

It has to match `BETTER_AUTH_URL` plus `/api/square/callback` exactly. Production needs https. Copy the **Application ID** and **Application secret** while you are here.

The page has no list of scopes to fill in. Proofline asks for these when an owner connects:

- `MERCHANT_PROFILE_READ`: the locations and their time zones
- `ITEMS_READ`: the items, to match them to products
- `ORDERS_READ`: what was sold and returned
- `PAYMENTS_READ`: needed to be told about payments and refunds

## 3. Add the webhook

Open **Webhooks**, then **Subscriptions**, and add one:

- URL: `https://proofline.tools/api/square/webhook`
- API version: `2026-12-16`, the one Proofline sends, or the newest offered
- Events: `payment.created`, `payment.updated`, `order.updated`, `refund.created`, `refund.updated`, `oauth.authorization.revoked`

Save it and copy the **Signature key**. The signature covers the URL as well as the message, so the URL must stay exactly as above, with no trailing slash.

`order.created` is left out on purpose: Square doesn't send it for sales rung up on its point of sale.

Square can't reach your own machine. When you test locally, use **Check now** on the Square page instead of the webhook.

## 4. Set the secrets

On your machine, put them in `.dev.vars` and restart `bun run dev`.

In production:

```bash
for s in SQUARE_ENV SQUARE_APP_ID SQUARE_APP_SECRET SQUARE_WEBHOOK_SIGNATURE_KEY; do bunx wrangler secret put $s --name proofline; done
```

All four have to exist before the next deploy, even when you aren't using Square yet. A blank value is fine and keeps it off. See [Deploy](deploy.md#square-and-quickbooks-secrets).

## 5. Try it in the sandbox

1. In the Developer Console open **Sandbox test accounts** and choose **Square Dashboard** next to the test account, in the same browser. Square's sandbox sign-in only works while that tab is open.
2. In the test dashboard add two or three items: a bottle whose SKU is a Proofline product code, a pour, and a T-shirt.
3. In Proofline, as the owner, open **Connections**, then **Square**, and press **Connect Square**.
4. Check the matches and the location, then confirm.
5. Sell something. Square's point of sale app doesn't work in the sandbox, so make a paid order with the [API Explorer](https://developer.squareup.com/explorer/square): create an order with a catalog item, then a payment for it with source `cnon:card-nonce-ok` ([test cards](https://developer.squareup.com/docs/devtools/sandbox/payments)).
6. Press **Check now**. The sale shows up and the bottle comes off the shelf.

Look hard at these the first time. They were built from Square's documentation and pretend responses, and no real account has answered yet:

- [ ] The owner comes back to Proofline connected after allowing access
- [ ] A sale arrives by itself within a few seconds (webhook, on the live site)
- [ ] A refund for one bottle of two puts one bottle back, once
- [ ] A refund made on the sale's own order isn't counted twice
- [ ] A voided order takes nothing off the shelf
- [ ] Disconnecting in Proofline removes it under Apps in Square
- [ ] Disconnecting in Square shows a Connect again message in Proofline

## 6. Go to production

1. Switch the console to **Production** and repeat steps 2 and 3 with the production values.
2. Put the production values in the four secrets, with `SQUARE_ENV` set to `production`.
3. Connect one real Square account, such as a friendly distillery's, and run the checklist again with one real sale and refund.

Square's OAuth pages describe going live as swapping sandbox credentials for production ones. They say nothing about a review for an app that isn't listed in Square's App Marketplace. If you want a listing, that has its own review. Ask Square's developer support before promising a customer a date.

## How it behaves

- **Two ways to sell.** *From tasting-room stock*: bottles leave bond with a taxpaid removal when they are moved to the tasting room, and sales come off that stock with no more tax. *Straight from bond*: sales go to the Reconciler, which drafts the taxpaid removal for someone to approve. Proofline never records a removal by itself.
- **What counts.** Completed orders at the locations you picked, from the start date on. A bottle takes one bottle; a pour takes its mL from an open bottle and opens the next one when it runs out.
- **Refunds.** A refunded bottle goes back on the shelf. A refunded pour doesn't.
- **Dates.** A sale belongs to the day at the Square location, by its time zone. If that month is already closed, it is recorded today.
- **Unmatched items** wait, are listed on the Square page, and are counted once you match them.
- **Nothing is counted twice.** Each order is stored with its Square version. Repeats and older versions change nothing.
- **Missed messages.** Proofline also asks Square for changes every five minutes, when the page opens, and on Check now. Once a day it looks back 73 hours, because a Square till can hold offline sales for 72.
- **Not covered.** A cocktail with two of your spirits (pick one), and custom amounts typed into the till.

## Where this comes from

Checked in December 2026:

- [OAuth overview](https://developer.squareup.com/docs/oauth-api/overview), [authorize URL](https://developer.squareup.com/docs/oauth-api/create-urls-for-square-authorization), [tokens](https://developer.squareup.com/docs/oauth-api/receive-and-manage-tokens), [refresh, revoke, limit scope](https://developer.squareup.com/docs/oauth-api/refresh-revoke-limit-scope), [move to production](https://developer.squareup.com/docs/oauth-api/movetoprod), [permissions](https://developer.squareup.com/docs/oauth-api/square-permissions)
- [ObtainToken](https://developer.squareup.com/reference/square/oauth-api/obtain-token), [RevokeToken](https://developer.squareup.com/reference/square/oauth-api/revoke-token)
- [Webhooks](https://developer.squareup.com/docs/webhooks/overview), [checking the signature](https://developer.squareup.com/docs/webhooks/step3validate), [payment events](https://developer.squareup.com/docs/payments-api/webhooks), [refund events](https://developer.squareup.com/docs/refunds-api/webhooks)
- [SearchOrders](https://developer.squareup.com/reference/square/orders-api/search-orders), [RetrieveOrder](https://developer.squareup.com/reference/square/orders-api/retrieve-order), [returns and exchanges](https://developer.squareup.com/docs/orders-api/order-returns-exchanges)
- [ListCatalog](https://developer.squareup.com/reference/square/catalog-api/list-catalog), [ListLocations](https://developer.squareup.com/reference/square/locations-api/list-locations)
- [Sandbox](https://developer.squareup.com/docs/devtools/sandbox/overview)
- [Versions](https://developer.squareup.com/docs/build-basics/versioning-overview), [errors](https://developer.squareup.com/docs/build-basics/general-considerations/handling-errors)
