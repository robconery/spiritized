# Security

## Reporting a problem

Please don't open a public issue for a security problem. Report it privately through GitHub instead:

1. Go to the [Security tab](https://github.com/robconery/sevenfigs-starter-kit/security) of this repo.
2. Click **Report a vulnerability**.
3. Describe the problem, how to reproduce it, and what someone could do with it.

You'll get a reply within a few days. Once there's a fix, it ships to `main` and the advisory is published with credit to you, unless you'd rather stay anonymous.

## What counts

Anything in this kit that could let someone get into an account that isn't theirs, change billing, read or delete another person's data, or get secrets out of a deployed app. Some examples:

- Bypassing email-code sign-in or its rate limits
- Forging or replaying Stripe webhooks
- Reaching another user's account page or subscription
- Secrets showing up in logs, responses or commits

Problems in the services the kit uses (Cloudflare, Stripe, Resend, Better Auth) should go to those projects.

## If you built on this kit

Security fixes land on `main`. Watch the repo (**Watch**, then **Custom**, then **Security alerts**) so you hear about them, and copy the fix into your own app.
