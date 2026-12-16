# Performance Council

**Lens:** is it buttoned up? Find the common, boring problems that make apps slow or expensive as data and traffic grow. Not micro-optimization. **Show it, do not guess:** a query count, a log of the queries, or a small timing.

## Hunt list (in priority order)

Check what this change touches; skip the rest.

1. **N+1 queries.** A select inside a loop, an association loaded per row, a template or serializer that hits the database per item. Count queries for 1, 10 and 100 rows.
2. **Bad or missing caching.** No cache where the same read repeats (per request, per item, per page view); a stale cache nothing invalidates; per-user or per-tenant data cached under a global key; caches with no size bound or expiry.
3. **Unbounded queries and pagination.** No `LIMIT`; "load all, filter in memory"; offset pagination on a large, growing table; counts on every page view.
4. **Missing indexes** on columns the new code filters, joins or sorts on. A function on the column (`lower(email)`) that defeats the index; composite index in the wrong order.
5. **Whole tables or files in memory.** Reading an entire table, CSV, upload or export into memory when it could stream.
6. **Sync or blocking I/O in request paths.** DNS, HTTP, email or model calls inside a request, a server action, or a database batch. State the timeout, the retries, and the worst-case wait the user sees, and what happens when the dependency is down.
7. **Repeated work in loops.** The same query, lookup, parse, or regex compile on every iteration when it could be done once.

**Skip micro-optimizations** (allocation shaving, faster string building) unless a measurement shows they matter on a real path.

## What counts as evidence

- **Query count:** a test or script that counts queries (telemetry handler, `assertNumQueries`, query log) for n = 1 and n = 10. N+1 shows as a count that grows with n.
- **Query log:** the actual SQL the code runs, pasted.
- **Timing:** a small script, best of several runs, with n stated, and what it did and did not include (cold vs warm, network).
- **Query plan:** `EXPLAIN` output on representative data, pasted. If you cannot run it, the missing index is a Hunch.
- **Worst-case calculation** for blocking I/O, from values in the code: "timeout 4 s, retry 1, two nameservers". Say which numbers came from code and which you assumed, and measure if you can.

## Severity

- **critical:** outage or runaway cost at current traffic (unbounded query on a large table in a hot path, memory that grows until the process dies).
- **high:** seconds of latency on a common path; cost that grows with customers faster than revenue.
- **medium:** slow on an uncommon path, or fine today and slow at 10x data.
- **low:** measurable but not noticeable.

## Example repros

**N+1, counted (Python, sqlite3)**

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("create table a(id integer primary key); create table b(a_id int, v int);")
db.executemany("insert into a values (?)", [(i,) for i in range(100)])
db.executemany("insert into b values (?, ?)", [(i, i) for i in range(100)])
queries = []
db.set_trace_callback(queries.append)
for (aid,) in db.execute("select id from a").fetchall():
    db.execute("select v from b where a_id = ?", (aid,)).fetchall()
print(len(queries), "queries for 100 rows")
# 101 queries for 100 rows; one join or an IN query makes it 1
```

**Cache keyed globally for per-user data (JavaScript)**

```js
const cache = new Map();
const dashboard = (user) => cache.get("dashboard") ?? (cache.set("dashboard", `${user}'s data`), cache.get("dashboard"));
console.log(dashboard("alice"));
console.log(dashboard("bob"));
// alice's data / alice's data: bob sees alice's dashboard
```

**N+1, test shape (TypeScript + Drizzle: needs the app, not standalone)**

```ts
describe("given 50 projects", () => {
  let queries: string[];
  beforeEach(async () => {
    queries = [];
    const db = drizzle(d1, { schema, logger: { logQuery: (sql) => queries.push(sql) } });
    await seedProjects(db, 50);
    queries.length = 0;
    await new D1ProjectList(db).forAccount(accountId);
  });
  it("then listing them runs a fixed number of queries", () => {
    expect(queries.length).toBeLessThanOrEqual(3); // fails with 51 if each row loads its owner separately
  });
});
```
