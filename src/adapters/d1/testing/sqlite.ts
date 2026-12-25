import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { drizzle } from "drizzle-orm/d1";

/**
 * For specs: a real SQLite in memory with every migration applied, behind the small part of
 * the D1 interface that Drizzle uses. The SQL under test is the SQL production runs.
 */
export function testDb() {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").filter((n) => n.endsWith(".sql")).sort()) sqlite.exec(readFileSync(`migrations/${f}`, "utf8"));
  const prepare = (text: string, params: unknown[] = []) => {
    const args = params as never[];
    return {
      bind: (...p: unknown[]) => prepare(text, p),
      all: async () => ({ results: sqlite.prepare(text).all(...args), success: true, meta: {} }),
      run: async () => ({ results: [], success: true, meta: sqlite.prepare(text).run(...args) }),
      raw: async () => {
        const s = sqlite.prepare(text);
        s.setReturnArrays(true);
        return s.all(...args);
      },
      text,
      args,
    };
  };
  const d1 = {
    prepare: (text: string) => prepare(text),
    // Like D1: every statement runs, or none does, and no other query gets in between.
    batch: async (statements: ReturnType<typeof prepare>[]) => {
      sqlite.exec("begin");
      try {
        const out = statements.map((s) => ({ results: sqlite.prepare(s.text).all(...s.args), success: true, meta: {} }));
        sqlite.exec("commit");
        return out;
      } catch (err) {
        sqlite.exec("rollback");
        throw err;
      }
    },
  };
  return { sqlite, db: drizzle<Record<string, never>>(d1 as never) };
}
