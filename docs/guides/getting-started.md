# Getting started

This guide takes you from a fresh clone to a running app with your own name on it. It takes about ten minutes and needs no accounts.

## 1. Get the code

Pick one:

- **Use this template.** On the GitHub page, click **Use this template**, then **Create a new repository**. You get your own repo with a clean history. Clone it.
- **Clone it directly.**
  ```bash
  git clone https://github.com/robconery/sevenfigs-starter-kit.git my-app
  cd my-app
  ```
  To push it to your own repo later, point `origin` somewhere else: `git remote set-url origin <your repo url>`.

## 2. Install and run

You need [Bun](https://bun.sh) 1.4 or newer (`curl -fsSL https://bun.sh/install | bash`) and Git.

```bash
bun install
cp .dev.vars.example .dev.vars
bun run dev
```

`bun run dev` creates the local database the first time, then serves the app at http://localhost:5173.

## 3. Sign in

1. Click **Get started**.
2. Type any email address and click **Email me a code**.
3. With no email key set, the code prints in the terminal where `bun run dev` runs: `Your sign-in code is 123456`. It works for 5 minutes.
4. Type the code. You land on the dashboard.

Signing in makes the account, so there is no separate sign-up page.

## 4. Make it yours

| What | Where |
| --- | --- |
| The name in the header, emails and Stripe checkout | `APP_NAME` in `.dev.vars` |
| Session signing secret | `BETTER_AUTH_SECRET` in `.dev.vars`. Make one with `openssl rand -base64 32` |
| The front page words | `src/app/page.tsx` |
| The signed-in page where your product lives | `src/app/dashboard/page.tsx` |
| Plans and prices shown on the front page and account page | `src/billing/plans.ts` |
| Colors and fonts | the `--color-*` and `--font-*` values at the top of `src/app/globals.css` |
| The favicon | `public/favicon.svg` |
| The Worker and database name | `name` in `cloudflare.config.ts` (do this before your first deploy) |
| The package name | `name` in `package.json` |

Restart `bun run dev` after you change `.dev.vars`.

## 5. Check everything

```bash
bun run check
```

This runs the type check, lint, the architecture check and the tests, the same as CI on GitHub.

`bun install` also turned on a Git pre-commit hook (`.claude/githooks/pre-commit`). It stops a commit that contains anything shaped like a live API key, or that breaks the architecture rules.

## Next

- [Start with your idea](idea-pipeline.md): run the idea pipeline before you build anything
- [Send real sign-in emails](email.md)
- [Take payments with Stripe](billing.md)
- [Deploy to Cloudflare](deploy.md)
- [Build your first feature with Claude Code](claude-code.md)
