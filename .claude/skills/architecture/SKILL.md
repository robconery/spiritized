---
name: architecture
description: The app's hexagonal-lite + CQS architecture. Load before adding a feature, a command, a query, a port, an adapter, or wiring anything together, and whenever the architecture check (bun run arch) reports a problem. Covers folder layout, the enforced rules, interfaces, the no-repository rule, the patterns in use and the composition root.
---

# Architecture: hexagonal-lite + CQS

Goal: built for change. Swap any adapter (D1, R2, email, payments, auth) without touching core. Build fast without building slop.

## It is enforced, not reviewed
`bun run arch` (`scripts/arch.mjs`) checks the rules below by reading the code. It runs after every edit (a Claude Code hook), before a turn ends, before every commit and push, and in `bun run check`. When it reports a problem, **fix the code**. Never edit the check, the hooks or the lint rules to get past it; if a rule truly can't be met, stop and ask the human.

| Rule id | What it enforces |
|---|---|
| `layers` | Who imports what: `app → wire() → core ← adapters` |
| `core-files` | Core files are `model.ts`, `ports.ts`, `commands.ts`, `queries.ts`, `*.spec.ts` |
| `commands` | A command is a class with one public method, `execute`, returning `Promise<void>` or `Promise<string>` |
| `queries` | `queries.ts` holds interfaces and read-model types only; every method returns data |
| `ports` | `ports.ts` holds interfaces and types only; ≤ 3 methods each; no generic CRUD names |
| `no-repositories` | No class or interface named `*Repository`, `*Repo` or `*Dao` anywhere |
| `d1-cqs` | A D1 class implements a core interface, and either reads or writes, never both |

## Layout

```
src/
  core/<feature>/        # pure TypeScript. Imports only other files in src/core (and zod)
    model.ts             # entities, value objects, rules, error classes (pure functions or classes)
    ports.ts             # interfaces this feature needs from the outside world
    commands.ts          # command classes (change state)
    queries.ts           # query interfaces + read-model types (return data)
    *.spec.ts            # BDD specs next to the code, fakes only
  core/shared/ports.ts   # cross-cutting ports: Mailer, Clock, IdGen, Logger
  core/testing/          # fakes and builders for specs
  adapters/              # driven side: implements ports. Never imports app or wiring
    d1/                  # Drizzle: query classes, lookup classes, writer classes
    r2/                  # file storage, when the app needs it (see `cloudflare`)
    email/               # Resend mailer (logs to the console in dev when there is no key)
    stripe/              # checkout, customer portal, signed webhook
    auth/                # Better Auth setup (email one-time codes, optional GitHub/Google OAuth)
    system/              # SystemClock, RandomIds, ConsoleLogger
  billing/plans.ts       # plan definitions (names, prices, limits)
  db/schema.ts           # Drizzle schema (shared contract)
  app/, components/      # driving side: routes, pages, server actions, components
  wiring.ts              # composition root: the ONLY place that creates adapters (exports wire())
```

Dependency arrows point inward only. `wiring.ts` sees everything. **Nothing under `src/app` or `src/components` imports from `src/adapters` or `src/db`**: it calls `wire()` and uses what comes back. When a feature's `commands.ts` or `queries.ts` grows past a screen, split it into a folder (`commands/<verb>.ts`).

## Commands (change state)

- One class, one public method: `execute(input)`. Dependencies via the constructor, typed as **interfaces**.
- Return `Promise<void>`, or `Promise<string>` for the handle of what was made: a new id, or the URL the user is sent to (Stripe Checkout).
- **Never return a result object or a read model.** To refuse, throw an error class from `model.ts`; the server action catches it and shows the message. To read, use a query.
- No exported functions, constants or error classes in `commands.ts`: those live in `model.ts`.

```ts
// core/projects/model.ts
export class PlanLimitReached extends Error {}

// core/projects/commands.ts
export class CreateProject {
  constructor(private readonly d: { projects: ProjectWriter; counts: ProjectCount; ids: IdGen; clock: Clock }) {}

  async execute(input: { accountId: string; name: string }): Promise<string> {
    if ((await this.d.counts.forAccount(input.accountId)) >= FREE_LIMIT) throw new PlanLimitReached("Upgrade to add more projects.");
    const project = newProject(this.d.ids.next(), input.accountId, input.name, this.d.clock.now()); // rules live in model.ts
    await this.d.projects.add(project);
    return project.id;
  }
}

// app/projects/actions.ts
try { await wire().createProject.execute({ accountId, name }); }
catch (err) { if (err instanceof PlanLimitReached) return { ok: false, message: err.message }; throw err; }
```

A command may read what it needs to decide (the count above), through a narrow read-only port. It never hands data back to the screen.

## Queries (return data)

- An interface in `queries.ts` plus its read-model type, shaped for one screen. No side effects, ever.
- Implemented directly against Drizzle in `adapters/d1`. A query may read any tables it needs.
- A rule that shapes the read (which plan someone is really on) is a pure function in `model.ts` that the adapter calls.

```ts
// core/projects/queries.ts
export type ProjectRow = { id: string; name: string; updatedAt: Date };
export interface ProjectList { forAccount(accountId: string): Promise<ProjectRow[]> }

// adapters/d1/projects.ts
export class D1ProjectList implements ProjectList { constructor(private readonly db: Db) {} /* select only */ }
export class D1ProjectWriter implements ProjectWriter { constructor(private readonly db: Db) {} /* insert/update/delete only */ }
```

The shipped example: `core/billing/queries.ts` (`BillingSummary`) → `D1BillingSummary`; `SubscriptionLookup` (reads a command needs) and `SubscriptionWriter` (writes) in `core/billing/ports.ts`.

## Ports, and no repositories

- ❌ `ProjectRepository.get/save/update/delete`, generic `Repository<T>`, base CRUD classes, one interface per table.
- ✅ Narrow, intention-named ports per need: `ProjectWriter.add`, `SubscriptionWriter.link`, `Mailer.send`, `Cancellation.cancelNow`.
- A port has 1 to 3 methods and is named for what the caller wants. Bigger? Split it by caller. One adapter class may implement several small ports (`StripeGateway` implements `Checkout`, `BillingPortal` and `Cancellation`).
- A port is either read-only or write-only. Writes return nothing or an id.
- Third-party SDKs (Stripe, Resend, Better Auth, R2) stay inside their adapter. Core sees a port, never the SDK's types.
- Classes depend on interfaces. No `instanceof` checks on adapters. No inheritance beyond `implements` (error classes extend `Error`).

## Patterns in use (reach for these, by name)
| Pattern | Where | Use it when |
|---|---|---|
| **Command** | `commands.ts` classes with `execute` | anything that changes state |
| **Adapter** | everything in `src/adapters` | wrapping an SDK, a binding or the database behind a port |
| **Strategy** | `mailer()` picks `ResendMailer` or `ConsoleMailer` | one port, several interchangeable behaviours chosen in wiring |
| **Null Object** | `ConsoleMailer` when there is no key | a missing service should do something harmless instead of forcing `if (x)` checks everywhere |
| **Decorator** | wrap a port in another class with the same interface | adding logging, retries, caching or timing without touching the adapter or the command |
| **Factory / Composition Root** | `wire()` | the one place that knows which concrete classes exist |
| **Value Object** | types and pure functions in `model.ts` | money, email addresses, date ranges: validate once, pass around safely |

Prefer composition. If you want a base class, you want a Decorator or a Strategy.

## Composition root

`src/wiring.ts` builds everything per request from the Cloudflare `env`:

```ts
export function wire() {
  const db = drizzle(appEnv.DB);
  return {
    createProject: new CreateProject({ projects: new D1ProjectWriter(db), counts: new D1ProjectCount(db), ids: new RandomIds(), clock: new SystemClock() }),
    projectList: new D1ProjectList(db),
  };
}
```

Server actions, pages and route handlers call `wire()`, then a command's `execute` or a query's method. Nothing else creates adapters. Expensive things (Better Auth) are built lazily inside `wire()`.

## Checklist for a new feature
1. Rules and errors in `core/<feature>/model.ts`.
2. Ports in `ports.ts`, query interfaces and read models in `queries.ts`.
3. Command classes in `commands.ts`.
4. Table in `src/db/schema.ts` + migration; D1 classes in `adapters/d1` (see `drizzle-d1`), one per interface, read or write.
5. Wire them in `wiring.ts`.
6. Route, action and UI in `app/` (see `vinext-react` and the design skills).
7. `bun run arch` is green (it already ran after each edit).
8. Specs: in the build phase, only for rules that are easy to get wrong. The full set comes in the hardening pass (see `bdd-testing`).
