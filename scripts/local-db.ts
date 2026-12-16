// Applies migrations to the local D1 database that `bun run dev` uses.
// Run with: bun scripts/local-db.ts [--reset]
//
// `cf d1 migrations apply --local` wants a real database id, which you do not
// have before the first deploy, so this writes to the local SQLite file directly
// and records each migration in d1_migrations the way the Cloudflare tools do.
import { Database } from "bun:sqlite";
import { createHash, createHmac } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

// The local file is keyed by "<binding>-<database name>" from cloudflare.config.ts.
const config = readFileSync(join(root, "cloudflare.config.ts"), "utf8");
const dbName = /DB:\s*bindings\.d1\(\{\s*name:\s*"([^"]+)"/.exec(config)?.[1];
if (!dbName) throw new Error('Could not find DB: bindings.d1({ name: "..." }) in cloudflare.config.ts');

function localFileName(name: string): string {
  const key = createHash("sha256").update("miniflare-D1DatabaseObject").digest();
  const nameHmac = createHmac("sha256", key).update(name).digest().subarray(0, 16);
  const hmac = createHmac("sha256", key).update(nameHmac).digest().subarray(0, 16);
  return Buffer.concat([nameHmac, hmac]).toString("hex") + ".sqlite";
}

const dir = join(root, ".cloudflare/state/v3/d1/miniflare-D1DatabaseObject");
const file = join(dir, localFileName(`DB-${dbName}`));

if (process.argv.includes("--reset") && existsSync(file)) {
  for (const suffix of ["", "-shm", "-wal"]) rmSync(file + suffix, { force: true });
  console.log("Removed the local database.");
}

mkdirSync(dir, { recursive: true });
const db = new Database(file, { create: true });
db.exec("PRAGMA journal_mode = WAL;");
db.exec(
  "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL);",
);

const applied = new Set((db.query("SELECT name FROM d1_migrations").all() as { name: string }[]).map((r) => r.name));
const migrations = join(root, "migrations");
let count = 0;
for (const name of readdirSync(migrations).filter((f) => f.endsWith(".sql")).sort()) {
  if (applied.has(name)) continue;
  const sql = readFileSync(join(migrations, name), "utf8").replaceAll("--> statement-breakpoint", "");
  db.transaction(() => {
    db.exec(sql);
    db.query("INSERT INTO d1_migrations (name) VALUES (?)").run(name);
  })();
  console.log(`Applied ${name}`);
  count++;
}
db.close();
console.log(count ? "Local database ready." : "Local database is up to date.");
