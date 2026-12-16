---
name: vinext-react
description: Practices for React 19 + vinext (Next.js App Router API on Vite, deployed to Cloudflare Workers). Load before building routes, pages, layouts, server actions, route handlers, or client components in src/app.
---

# vinext + React

vinext is the Next.js App Router API reimplemented on Vite. Write normal Next.js code; it runs on Vite and deploys to Cloudflare Workers.

## Commands
- Dev `bun run dev` · Build `bun run build` · Deploy `bun run deploy` (lead only).
- Compatibility scan: `bunx vinext check`.

## Known gaps (avoid)
- `"use cache"` / Cache Components / PPR: partial. Don't rely on them.
- Build-time image and font optimization: not there. Keep images small; serve them from R2 or `public/`.
- Native modules (`sharp`, `satori`, `resvg`) can break in dev and on Workers. Test anything that uses them in a production build early.
- `runtime` / `preferredRegion` route config is ignored.

## Server vs client
- Default is a Server Component. Add `"use client"` only for interactivity (clicks, state, effects, browser APIs).
- Push `"use client"` to the leaves. Pages and layouts stay server.
- Bindings (`env.DB`) and secrets are server-only: `import { env } from "cloudflare:workers"`. Never import them in client files.
- Server components and actions call `wire()`, then a command or query. No Drizzle, Stripe or Resend in `app/`.

## Mutations
- Server Actions for form and button mutations. Each action: check the session → validate input (zod) → `wire().someCommand.execute()` → `revalidatePath` or return a minimal result. A command refuses by throwing an error class from core's `model.ts`: catch that class and return its message; rethrow anything else.
- Pages read through queries: `await wire().projectList.forAccount(id)`. Nothing in `src/app` or `src/components` imports from `src/adapters` or `src/db` (`bun run arch` fails the edit); if a page needs something new, add it to what `wire()` returns.
- Route handlers (`app/**/route.ts`) only for external callers: Better Auth's handler, OAuth callbacks, the Stripe webhook.
- The Stripe webhook handler reads the raw body and verifies the signature before it trusts anything.
- Actions are thin. No business rules in them.

## Auth and billing in the UI
- Read the session on the server (`getUser()` / `requireUser()` in `src/app/lib/session.ts`, which ask `wire().currentUser`) and redirect signed-out users from protected layouts. Never trust a user or account id sent by the client.
- Sign-in is an email one-time code (sent by Resend; printed to the console in dev when there is no key). GitHub and Google buttons show only when their keys are set.
- Upgrade = a server action that creates a Stripe Checkout session and redirects. Manage billing = a server action that opens the Stripe customer portal. Plans come from `src/billing/plans.ts`; never hard-code prices in components.
- Plan access is decided on the server from the stored subscription, not from what the checkout redirect says.

## React 19 habits
- `useOptimistic` for actions that should feel instant.
- `useActionState` for form state and pending. `useTransition` for non-form actions.
- No `useEffect` for data fetching. Fetch on the server.
- Keys are stable ids, never indexes.
- Components small and dumb; props in, events out. Logic lives in core.

## UI rules
- Before any UI work, load the installed design skills from `UI_SKILLS` in `.claude/hooks/lib.mjs` (the edit hook checks).
- Tailwind 4. Design tokens (colors, radius, spacing) live in one place in the global CSS; components use them, not raw values.
- Mobile-first, works one-handed on a phone and holds up on a wide screen.
- Tap targets at least 44px. Visible focus states. Real labels on every input. Meets WCAG AA contrast.
- Every screen has its empty, loading and error state designed, not left to chance.
