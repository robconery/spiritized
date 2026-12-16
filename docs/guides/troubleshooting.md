# Troubleshooting

### `bun run dev` says port 5173 is in use

Another dev server is running. Stop it, or find it with `lsof -i :5173`. The port is fixed because the OAuth callback URLs use it.

### I don't see the sign-in code

With no `RESEND_API_KEY`, the code prints in the terminal where `bun run dev` runs. Search for `Your sign-in code is`. If you set a key and the screen shows an error, the reason is in the terminal too. Most often the domain in `MAIL_FROM` isn't verified in Resend.

### "We just sent a code. Ask again in N seconds."

A new code can be requested 30 seconds after the last one. Codes work for 5 minutes and allow 5 tries.

### The GitHub or Google button is missing

Each button appears only when both its client ID and secret are set. Check `.dev.vars` and restart `bun run dev`.

### OAuth says the redirect URI doesn't match

The callback URL in the provider's settings must match exactly: `http://localhost:5173/api/auth/callback/github` (or `/google`) locally, and your real domain in production. In production, `BETTER_AUTH_URL` must also be your real URL.

### The account page still says Free after I paid

The webhook didn't reach the app. Locally, check that `stripe listen --forward-to localhost:5173/api/stripe/webhook` is running and that `STRIPE_WEBHOOK_SECRET` in `.dev.vars` matches what it printed. In production, check the endpoint's recent deliveries in the Stripe dashboard.

### The local database is in a strange state

```bash
bun run db:reset
```

This wipes it and applies the migrations again. Everyone has to sign in again.

### `bun test` fails

Use `bun run test`. The specs are written for Vitest, and `bun test` runs Bun's own test runner instead.

### Deploy commands use the wrong Cloudflare account

If `CLOUDFLARE_API_KEY` or `CLOUDFLARE_API_TOKEN` is set in your shell, the CLI uses it instead of your `bunx cf auth login` and `bunx wrangler login` sessions. `unset` it and try again.

### A Claude Code hook blocked an edit or a commit

The message says which rule.

### Still stuck?

[Open an issue](https://github.com/robconery/sevenfigs-starter-kit/issues/new) with what you ran, what you expected and what happened.
