---
name: drizzle-d1
description: Drizzle ORM on Cloudflare D1 (SQLite) for the app - schema, migrations, query and command adapters, testing against a real SQLite. Load before changing src/db/schema.ts, writing migrations, or writing anything in src/adapters/d1.
---

# Drizzle + D1

## Packages
- `drizzle-orm` (runtime) · `drizzle-kit` (dev, migrations)

## Schema (`src/db/schema.ts`)
- `sqliteTable` from `drizzle-orm/sqlite-core`.
- Ids: `text("id").primaryKey()` with ids from the `IdGen` port (not autoincrement).
- Timestamps: `integer("created_at", { mode: "timestamp_ms" })`.
- Booleans: `integer(..., { mode: "boolean" })`. Enums: `text(..., { enum: [...] })`.
- Money: integer minor units (cents) plus a currency column. Never floats.
- Index every column used in a `where` or `join`.
- Export inferred row types: `type ProjectRow = typeof projects.$inferSelect`. Rows stay in adapters; map to core types at the edge.
- Better Auth's tables (user, session, account, verification) live in the same schema. Change them only the way Better Auth documents.

## Migrations
- `drizzle.config.ts`: `dialect: "sqlite"`, `schema: "./src/db/schema.ts"`, `out: "./migrations"`.
- Generate: `bun run db:generate`, then read the SQL it wrote in `migrations/`, then commit both.
- Apply locally: `bun run db:local` (runs `scripts/local-db.ts` against the local database `bun run dev` uses).
- Apply remotely (⛔ lead only, when told): `for f in migrations/0*.sql; do bunx wrangler d1 execute <your-db> --remote --yes --file "$f" || break; done` (or one new file with `--file`).
- Never edit an applied migration. Add a new one.

## Client
```ts
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
export type Db = ReturnType<typeof drizzle<typeof schema>>;
// created per request in wiring.ts: drizzle(env.DB, { schema })
```

## Adapters (CQS, no repositories)
`bun run arch` enforces this section (rule `d1-cqs`): every class here `implements` an interface from `src/core`, and a class either reads (`select`, `db.query.*`) or writes (`insert`, `update`, `delete`, `batch`), never both. Write methods return `Promise<void>` or an id.
- **Query adapter** = one class implementing one core query interface. Select exactly the columns the screen needs. Use the `db.query.*` relational API or `select().from().leftJoin()`.
- **Writer** = one class per narrow write port (`D1ProjectWriter`). Multi-statement writes go in `db.batch([...])`.
- **Lookup** = a read a command needs before it acts (`D1SubscriptionLookup`). Its own class and its own port, separate from the writer.
- Need to know whether a write hit a row? Look it up first through a lookup port; don't return a flag from the write.
- ❌ No `BaseRepository`, no generic `findById/save` helpers, no exposing `Db` outside `adapters/d1` and `wiring.ts`.
- Map rows to core types in the adapter. Core never sees Drizzle types.
- Every query that belongs to an account filters by that account's id. Ids from the client are claims, not proof.

## Testing
- D1 adapter specs are written in the hardening pass, not while prototyping (see `bdd-testing`).
- They need a real SQLite with the migrations applied (for example `@cloudflare/vitest-pool-workers` with `readD1Migrations` + `applyD1Migrations`). Add their folder to `vitest.config.ts`.
- Seed with builders, then BDD given/when/then, one assertion per test (see `bdd-testing`).
