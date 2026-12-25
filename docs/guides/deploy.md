# Deploy to Cloudflare

The app runs as one Cloudflare Worker with a D1 database and an R2 bucket for files. The free plan covers a small app.

In the commands below, `<your-app-name>` is the `name` you set in `cloudflare.config.ts`.

## Before you start

- If `CLOUDFLARE_API_KEY` or `CLOUDFLARE_API_TOKEN` is set in your shell, `unset` it. Otherwise the CLIs use it instead of your login and may deploy to the wrong account.
- Log in to both CLIs once:
  ```bash
  bunx cf auth login
  bunx wrangler login
  ```

## First deploy

1. **Name it.** In `cloudflare.config.ts`, change `name`, the D1 `name` and the R2 `name` (`starter-kit-files`) to your app's name. They become real resource names in your Cloudflare account.

   Turn on R2 first: in the Cloudflare dashboard open **R2 Object Storage** and choose **Purchase R2**. The free tier covers 10 GB, but it asks for a card. If the deploy later says the bucket is missing, create it with `bunx wrangler r2 bucket create <your-app>-files` and deploy again.

2. **Write a production secrets file.** The Worker can't be created without its secrets, so the first deploy passes them in from a file. Write it somewhere Git ignores, such as `.dev.vars.production`, one `KEY=value` per line:
   ```
   APP_NAME=Your App
   BETTER_AUTH_SECRET=        # a new one: openssl rand -base64 32
   BETTER_AUTH_URL=https://your-domain.com
   RESEND_API_KEY=re_...
   MAIL_FROM=Your App <hello@your-domain.com>
   GOOGLE_CLIENT_ID=
   GOOGLE_CLIENT_SECRET=
   AI_KEY_SECRET=              # seals each company's AI key: openssl rand -base64 32 (docs/guides/ask.md)
   ANTHROPIC_API_KEY=          # optional: app-wide Claude fallback for companies with no key
   STRIPE_SECRET_KEY=
   STRIPE_WEBHOOK_SECRET=
   STRIPE_PRICE_FOUNDING_1=
   STRIPE_PRICE_FOUNDING_2=
   STRIPE_PRICE_FOUNDING_3=
   STRIPE_PRICE_FOUNDING_4=
   ```
   Add every other name declared with `bindings.secret()` in `cloudflare.config.ts` too, blank if you don't use it yet. A deploy stops when one is missing. Use a new `BETTER_AUTH_SECRET`, not the one from `.dev.vars`. `BETTER_AUTH_URL` has no trailing slash. If you don't have a domain yet, deploy once, then set it to your `*.workers.dev` URL (see step 6).

3. **Build and deploy:**
   ```bash
   bun run build
   bunx cf deploy --secrets-file .dev.vars.production
   ```
   This creates the Worker, the D1 database and the R2 bucket, and prints your URL.

4. **Delete the secrets file.** Production secrets now live in Cloudflare.
   ```bash
   rm .dev.vars.production
   ```

5. **Create the tables** in the live database, applying each migration in order:
   ```bash
   for f in migrations/0*.sql; do bunx wrangler d1 execute <your-app-name> --remote --yes --file "$f" || break; done
   ```

6. **Check it.** Open the URL and sign in with your email. If you used the `*.workers.dev` URL, set it as `BETTER_AUTH_URL` now:
   ```bash
   bunx wrangler secret put BETTER_AUTH_URL --name <your-app-name>
   ```

Email sign-in needs `RESEND_API_KEY` in production, because codes never print to the logs there. See [Email with Resend](email.md).

## Everyday deploys

```bash
bun run check
bun run deploy
```

Secrets stay put between deploys.

## Add or change a secret

```bash
for n in 1 2 3 4; do bunx wrangler secret put STRIPE_PRICE_FOUNDING_$n --name <your-app-name>; done
```

It asks for the value. Every secret the app reads must also be declared with `bindings.secret()` in `cloudflare.config.ts` and listed, with no value, in `.dev.vars.example`.

### Square and QuickBooks secrets

Seven secrets came with the [Square](square.md) and [QuickBooks](quickbooks.md) connections. They have to exist before the first deploy that includes them, or the deploy stops with "The following required secrets have not been set". Blank values are fine and keep a connection off. To set them all blank, write a file Git ignores, `.dev.vars.connections`:

```
SQUARE_ENV=
SQUARE_APP_ID=
SQUARE_APP_SECRET=
SQUARE_WEBHOOK_SIGNATURE_KEY=
QBO_ENV=
QBO_CLIENT_ID=
QBO_CLIENT_SECRET=
```

Then `bun run build && bunx cf deploy --secrets-file .dev.vars.connections`, and delete the file. The other secrets stay as they are.

The Worker also runs on a timer every five minutes to catch up with both. It is set in `cloudflare.config.ts` and goes live with the deploy.

## Database changes

1. Change `src/db/schema.ts`.
2. Write the migration: `bun run db:generate`. It lands in `migrations/`.
3. Apply it locally: `bun run db:local`.
4. Apply it to production before you deploy the code that needs it:
   ```bash
   bunx wrangler d1 execute <your-app-name> --remote --yes --file migrations/0001_your_change.sql
   ```
5. Deploy.

Write migrations that add things (new tables, new nullable columns) so the old code keeps working while the new code rolls out.

## A custom domain

If your domain's DNS is on Cloudflare, uncomment `domains` in `cloudflare.config.ts`, put your domain there and deploy again. Then update `BETTER_AUTH_URL`, your OAuth callback URLs and your Stripe webhook endpoint to the new domain.

## Checklist before real customers

- [ ] `name` in `cloudflare.config.ts` is your app's name
- [ ] `BETTER_AUTH_SECRET` in production is new and random
- [ ] `BETTER_AUTH_URL` is your real URL, with no trailing slash
- [ ] Resend domain verified, `RESEND_API_KEY` and `MAIL_FROM` set
- [ ] OAuth apps have production callback URLs, and the Google consent screen is published
- [ ] Stripe live mode: product, price, webhook endpoint, signing secret and customer portal
- [ ] You signed in, upgraded and cancelled once yourself
