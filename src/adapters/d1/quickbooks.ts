import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { Account, Mapping } from "../../core/quickbooks/model/accounts";
import type { Link } from "../../core/quickbooks/model/sync";
import type { BooksSetupWriter, LinkClaims, LinkNotes } from "../../core/quickbooks/ports";
import type { BooksSetup, BooksSetupReader, LinkReader } from "../../core/quickbooks/queries";
import * as t from "../../db/schema";

type Db = DrizzleD1Database<Record<string, never>>;
type Key = Pick<Link, "orgId" | "realmId" | "kind" | "localId">;
const L = t.qboLink;
const at = (k: Key) => and(eq(L.orgId, k.orgId), eq(L.realmId, k.realmId), eq(L.kind, k.kind), eq(L.localId, k.localId));
const target = [L.orgId, L.realmId, L.kind, L.localId];

/** Reads: a QuickBooks company's chart and mapping. */
export class D1BooksSetup implements BooksSetupReader {
  constructor(private readonly db: Db) {}
  async setup(orgId: string, realmId: string): Promise<BooksSetup | null> {
    const [row] = await this.db.select().from(t.qboSetup).where(and(eq(t.qboSetup.orgId, orgId), eq(t.qboSetup.realmId, realmId))).limit(1);
    return row ? { ...row, mapping: row.mapping as Mapping | null } : null;
  }
}

/** Writes: a QuickBooks company's chart and mapping. */
export class D1BooksSetupWriter implements BooksSetupWriter {
  constructor(private readonly db: Db) {}
  async readChart(i: { orgId: string; realmId: string; accounts: Account[]; customNumbers: boolean; at: Date }) {
    const read = { chart: i.accounts, customNumbers: i.customNumbers, readAt: i.at };
    await this.db.insert(t.qboSetup).values({ orgId: i.orgId, realmId: i.realmId, ...read }).onConflictDoUpdate({ target: [t.qboSetup.orgId, t.qboSetup.realmId], set: read });
  }
  async confirm(i: { orgId: string; realmId: string; mapping: Mapping; startsOn: string; by: string; at: Date }) {
    await this.db.update(t.qboSetup).set({ mapping: i.mapping, startsOn: i.startsOn, confirmedBy: i.by, confirmedAt: i.at }).where(and(eq(t.qboSetup.orgId, i.orgId), eq(t.qboSetup.realmId, i.realmId)));
  }
}

/** Reads: what has been sent to QuickBooks. */
export class D1Links implements LinkReader {
  constructor(private readonly db: Db) {}
  async forRealm(orgId: string, realmId: string): Promise<Link[]> {
    return this.db.select().from(L).where(and(eq(L.orgId, orgId), eq(L.realmId, realmId)));
  }
  async one(k: Key): Promise<Link | null> {
    const [row] = await this.db.select().from(L).where(at(k)).limit(1);
    return row ?? null;
  }
}

/** Writes: one entry's try. Taking it is a single statement, so two runs can't send the same entry at once. */
export class D1LinkClaims implements LinkClaims {
  constructor(private readonly db: Db) {}
  async claim(k: Key, i: { claim: string; requestId: string; now: Date; until: Date }) {
    await this.db
      .insert(L)
      .values({ ...k, claim: i.claim, claimUntil: i.until, requestId: i.requestId })
      .onConflictDoUpdate({ target, set: { claim: i.claim, claimUntil: i.until, requestId: sql`coalesce(${L.requestId}, excluded.request_id)` }, setWhere: or(isNull(L.claimUntil), lt(L.claimUntil, i.now)) });
  }
  async settle(k: Key, claim: string, r: Pick<Link, "qboId" | "syncToken" | "fingerprint" | "requestId" | "attempts" | "nextTryAt" | "failed" | "code" | "detail" | "syncedAt">) {
    await this.db.update(L).set({ ...r, claim: null, claimUntil: null }).where(and(at(k), eq(L.claim, claim)));
  }
}

/** Writes: remembered customers, suppliers and items, and another go for a failed entry. */
export class D1LinkNotes implements LinkNotes {
  constructor(private readonly db: Db) {}
  async remember(k: Key, qboId: string, when: Date) {
    await this.db.insert(L).values({ ...k, qboId, syncedAt: when }).onConflictDoUpdate({ target, set: { qboId, syncedAt: when } });
  }
  async forget(k: Key) {
    await this.db.delete(L).where(at(k));
  }
  async tryAgain(k: Key, fresh: { newEntry: boolean; anyVersion: boolean }) {
    await this.db
      .update(L)
      .set({ failed: false, attempts: 0, nextTryAt: null, code: null, detail: null, ...(fresh.newEntry ? { qboId: null, fingerprint: null } : {}), ...(fresh.newEntry || fresh.anyVersion ? { syncToken: null } : {}) })
      .where(at(k));
  }
}
