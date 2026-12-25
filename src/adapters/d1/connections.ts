import { and, asc, eq, isNull, lt, or, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { ConnectState, Connection, Provider } from "../../core/connections/model";
import type { CheckLog, ConnectionWriter, RefreshLease, StateWriter } from "../../core/connections/ports";
import type { ConnectionLookup, StateLookup } from "../../core/connections/queries";
import * as t from "../../db/schema";

type Db = DrizzleD1Database<Record<string, never>>;
const mine = (orgId: string, provider: Provider) => and(eq(t.connection.orgId, orgId), eq(t.connection.provider, provider));

/** Reads: a company's Square and QuickBooks connections. */
export class D1Connections implements ConnectionLookup {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string, provider: Provider): Promise<Connection | null> {
    const [row] = await this.db.select().from(t.connection).where(mine(orgId, provider)).limit(1);
    return row ?? null;
  }
  async holderOf(provider: Provider, env: string, externalId: string) {
    const [row] = await this.db.select({ orgId: t.connection.orgId }).from(t.connection).where(and(eq(t.connection.provider, provider), eq(t.connection.env, env), eq(t.connection.externalId, externalId))).limit(1);
    return row?.orgId ?? null;
  }
  async due(env: Partial<Record<Provider, string>>, limit: number) {
    const on = (Object.entries(env) as [Provider, string][]).map(([p, e]) => and(eq(t.connection.provider, p), eq(t.connection.env, e)));
    if (!on.length) return [];
    // Never checked sorts first: SQLite puts nulls before every date.
    return this.db.select({ orgId: t.connection.orgId, provider: t.connection.provider }).from(t.connection).where(and(isNull(t.connection.broken), or(...on))).orderBy(asc(t.connection.checkedAt)).limit(limit);
  }
}

/** Writes: connecting, forgetting and marking broken, and when each was last checked. */
export class D1ConnectionWriter implements ConnectionWriter, CheckLog {
  constructor(private readonly db: Db) {}
  async connect(c: Connection) {
    await this.db.insert(t.connection).values(c).onConflictDoUpdate({ target: [t.connection.orgId, t.connection.provider], set: c });
  }
  async forget(orgId: string, provider: Provider) {
    await this.db.delete(t.connection).where(mine(orgId, provider));
  }
  async markBroken(orgId: string, provider: Provider, reason: string) {
    await this.db.update(t.connection).set({ broken: reason }).where(mine(orgId, provider));
  }
  async checked(orgId: string, provider: Provider, at: Date) {
    await this.db.update(t.connection).set({ checkedAt: at }).where(mine(orgId, provider));
  }
}

/** Writes: the one-at-a-time token refresh. Each is a single update, so SQLite lets only one claim win. */
export class D1RefreshLease implements RefreshLease {
  constructor(private readonly db: Db) {}
  async claim(i: { orgId: string; provider: Provider; version: number; claim: string; now: Date; until: Date }) {
    await this.db
      .update(t.connection)
      .set({ claim: i.claim, claimUntil: i.until })
      .where(and(mine(i.orgId, i.provider), eq(t.connection.version, i.version), or(isNull(t.connection.claimUntil), lt(t.connection.claimUntil, i.now))));
  }
  async keep(i: { orgId: string; provider: Provider; claim: string; sealedAccess: string; sealedRefresh: string; expiresAt: Date; refreshExpiresAt: Date | null }) {
    await this.db
      .update(t.connection)
      .set({ sealedAccess: i.sealedAccess, sealedRefresh: i.sealedRefresh, expiresAt: i.expiresAt, refreshExpiresAt: i.refreshExpiresAt, version: sql`${t.connection.version} + 1`, broken: null, claim: null, claimUntil: null })
      .where(and(mine(i.orgId, i.provider), eq(t.connection.claim, i.claim)));
  }
  async release(orgId: string, provider: Provider, claim: string) {
    await this.db.update(t.connection).set({ claim: null, claimUntil: null }).where(and(mine(orgId, provider), eq(t.connection.claim, claim)));
  }
}

/** Reads: a sign-in someone started. */
export class D1States implements StateLookup {
  constructor(private readonly db: Db) {}
  async byHash(hash: string): Promise<ConnectState | null> {
    const [row] = await this.db.select().from(t.connectState).where(eq(t.connectState.hash, hash)).limit(1);
    return row ?? null;
  }
}

/** Writes: starting and spending sign-ins. */
export class D1StateWriter implements StateWriter {
  constructor(private readonly db: Db) {}
  async issue(s: ConnectState) {
    await this.db.batch([
      // Old sign-ins of the same person go, so the table stays small.
      this.db.delete(t.connectState).where(and(eq(t.connectState.orgId, s.orgId), eq(t.connectState.userId, s.userId), eq(t.connectState.provider, s.provider))),
      this.db.insert(t.connectState).values(s),
    ]);
  }
  async spend(hash: string, by: string) {
    await this.db.update(t.connectState).set({ usedBy: by }).where(and(eq(t.connectState.hash, hash), isNull(t.connectState.usedBy)));
  }
}
