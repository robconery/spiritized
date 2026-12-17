import { and, desc, eq, isNull } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { ApiKey, ApiKeyView } from "../../core/access/model";
import type { KeyWriter } from "../../core/access/ports";
import type { KeyList, KeyLookup } from "../../core/access/queries";
import * as t from "../../db/schema";

type Db = DrizzleD1Database<Record<string, never>>;

/** Reads: a live key by its hash. */
export class D1KeyLookup implements KeyLookup {
  constructor(private readonly db: Db) {}
  async byHash(hash: string): Promise<ApiKey | null> {
    const [row] = await this.db.select().from(t.apiKey).where(and(eq(t.apiKey.hash, hash), isNull(t.apiKey.revokedAt))).limit(1);
    return row ?? null;
  }
}

/** Reads: a company's keys with their owners' names, without hashes. */
export class D1KeyList implements KeyList {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string): Promise<ApiKeyView[]> {
    const rows = await this.db
      .select({ id: t.apiKey.id, orgId: t.apiKey.orgId, userId: t.apiKey.userId, name: t.apiKey.name, prefix: t.apiKey.prefix, createdAt: t.apiKey.createdAt, lastUsedAt: t.apiKey.lastUsedAt, revokedAt: t.apiKey.revokedAt, ownerName: t.user.name, ownerEmail: t.user.email })
      .from(t.apiKey)
      .innerJoin(t.user, eq(t.user.id, t.apiKey.userId))
      .where(eq(t.apiKey.orgId, orgId))
      .orderBy(desc(t.apiKey.createdAt));
    return rows.map(({ ownerEmail, ...r }) => ({ ...r, ownerName: r.ownerName || ownerEmail }));
  }
}

/** Writes: add, revoke and touch keys. */
export class D1KeyWriter implements KeyWriter {
  constructor(private readonly db: Db) {}
  async add(key: ApiKey) {
    await this.db.insert(t.apiKey).values(key);
  }
  async revoke(orgId: string, id: string, at: Date) {
    await this.db.update(t.apiKey).set({ revokedAt: at }).where(and(eq(t.apiKey.orgId, orgId), eq(t.apiKey.id, id)));
  }
  async touch(id: string, at: Date) {
    await this.db.update(t.apiKey).set({ lastUsedAt: at }).where(eq(t.apiKey.id, id));
  }
}
