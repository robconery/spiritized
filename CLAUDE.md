# SaaS Starter Kit

A starting point for a SaaS app: sign-in, billing and a clean place to add features. It runs on Cloudflare Workers. Product docs live in `docs/` (spec, plan, decisions); the `pm` skill creates them when they are missing.

## How we work
The goal is a prototype people can see, fast: from idea to a good-looking app with a way to make money, in front of real people as soon as possible.
- **Build phase:** straight on `main`. No review rounds, no test-first ceremony, no GitHub issues, pull requests or merges to wait on. Quality comes from the skills and from the architecture check, which is code, not opinion.
- **Harden phase:** one full review, test and refactor pass (the `harden` skill, four councils), run once when the human says launch.
- **GitHub** is a backup and a place to deploy from. Offer to push when work is piling up locally; never open issues or pull requests unless asked.

## Start here
No `docs/spec.md` yet? Load the `idea-pipeline` skill and run it before anything else. It interviews the user about their idea, researches and tests it, works out how it makes money, writes the offer (`offer.md`) and the landing page copy (`landing.md`) for an idea that survives, builds three prototypes in `docs/ideas/`, and writes `docs/spec.md` and `docs/plan.md` from the direction they pick. Guide: `docs/guides/idea-pipeline.md`.

## Stack
- vinext (Next.js App Router API on Vite), React 19 server components and server actions, on Cloudflare Workers. Config in `cloudflare.config.ts` (`cf` CLI).
- D1 (SQLite) with Drizzle for data. R2 for files: uploads go through the `FileWriter` port, and everything stored under `public/` is served at `/files/<path>`. Tailwind 4. Vitest. ESLint. TypeScript strict. bun is the package manager.
- Auth: Better Auth with email one-time codes sent by Resend (printed to the console in dev when there is no key), optional GitHub and Google OAuth.
- Billing: Stripe Checkout, customer portal and a signed webhook. Plans in `src/billing/plans.ts`.
- Secrets live in `.dev.vars` (copy `.dev.vars.example`). Never commit them.

## Commands
- `bun run dev` · `bun run build` · `bun run test` (Vitest; never `bun test`) · `bun run typecheck` · `bun run lint`
- `bun run arch`: the architecture check (layers and command-query separation). `bun run check` runs typecheck, lint, arch and tests. `bun run check:launch` adds a build and `bun audit`.
- `bun run db:generate` writes a migration to `migrations/` from `src/db/schema.ts`. `bun run db:local` applies migrations to the local database.
- `bun run deploy` deploys to Cloudflare. Only when the human says so.

## Layout
- `src/core/<feature>/`: pure TypeScript. `model.ts`, `ports.ts`, `commands.ts`, `queries.ts`, `*.spec.ts`.
- `src/adapters/<tech>/`: `d1`, `email` (Resend), `stripe`, `r2` (files), `auth` (Better Auth), `system`. They implement core's ports.
- `src/wiring.ts`: the composition root. `wire()` is the only place adapters are created.
- `src/app/`, `src/components/`: routes, pages, server actions, UI. They call `wire()`, then a command or query. They never import an adapter or the database.
- `src/db/schema.ts`: the Drizzle schema.
- `scripts/arch.mjs`: the architecture check.
- `docs/guides/`: the setup guides people read. Update the matching guide and the README when setup, a command or a secret changes.

## Rules (enforced by `bun run arch`, on every edit)
- Hexagonal-lite: `app → wire() → core ← adapters`. Core imports nothing from Drizzle, Cloudflare, React, Stripe, Resend or Better Auth.
- CQS: a command is a class with `execute` that changes state and returns nothing or an id; it refuses by throwing an error from `model.ts`. A query is an interface in `queries.ts` that returns data and changes nothing. A D1 class reads or writes, never both.
- No repository pattern. Small ports (≤ 3 methods) named for what the caller needs.
- Depend on interfaces (ports), never on concrete adapters.
- The check failed? Fix the code. Never edit `scripts/arch.mjs`, the hooks or the lint rules to get past it.

## Rules (yours to keep)
- UI is a first-class requirement: load the design skills before any UI and make every screen look finished.
- Tests are BDD (given/when/then, one assertion per test, fakes over mocks). Build phase: only rules that are easy to get wrong. Harden phase: everything.
- Log every decision in `docs/decisions.md`. Track work in `docs/plan.md`. No GitHub issues.
- Trunk-based: work on `main`, small commits, `<type>: <what>`.

## Skills (`.claude/skills/`, load before working in that area)
- `idea-pipeline`: first, in a new project, before the spec exists.
- `pm`: at the start and end of every task (after the idea pipeline, in a new project), and whenever something is decided.
- `product-design`: on every spec discussion and at the start of every feature.
- `architecture`: adding a feature, command, query, port, adapter or wiring, or when `bun run arch` complains.
- `design-taste-frontend` and `interface-design`: before any UI work, including pipeline prototypes.
- `vinext-react`: routes, pages, server actions, client components, auth and billing UI.
- `drizzle-d1`: schema, migrations, D1 adapters.
- `cloudflare`: bindings, secrets, R2, `cloudflare.config.ts`, deploys.
- `bdd-testing`: before writing or changing any test.
- `orchestrator`: only when the human says go. Builds the sprint roadmap in `docs/plan.md` (process in `.claude/skills/orchestrator/orchestration.md`).
- `harden`: only when the human says launch. The full review, test and refactor pass.
- `app-store-prep`: when the human asks for an iPhone or Android app. This copy only points to the full skill in the SevenFigs Vault.

## Agents, councils and hooks (`.claude/`)
- `builder` agent: one part of a big sprint in its own worktree, started with the Agent tool (`isolation: "worktree"`) when parts don't share files. Most sprints don't need it.
- Councils: `security-council`, `performance-council`, `quality-council`, `chaos-council`. They run in the hardening pass, or when asked for by name. Hunt lists in `.claude/councils/`, the three voices in `.claude/members/`.
- Hooks in `.claude/hooks/`: the architecture check after every edit and before a turn ends, and the design-skills check before UI edits. A hook blocked you? Fix the cause; never work around it.
- `bun install` turns on the one git hook (`.claude/githooks/pre-commit`: no secrets, architecture check).
- UI work: the edit hook requires the design skills listed in `UI_SKILLS` in `.claude/hooks/lib.mjs`, if they are installed. Edit that list to match yours.
