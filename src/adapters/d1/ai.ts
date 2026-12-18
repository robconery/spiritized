import { and, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { type AiConnection, type AiProvider, isProvider } from "../../core/ai/model";
import type { AiKeyWriter } from "../../core/ai/ports";
import type { AiConnectionView, AiConnections, AiSecrets } from "../../core/ai/queries";
import * as t from "../../db/schema";

type Db = DrizzleD1Database<Record<string, never>>;

/** Reads: a company's AI connections, without the keys. */
export class D1AiConnections implements AiConnections {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string): Promise<AiConnectionView[]> {
    const rows = await this.db.select({ provider: t.aiKey.provider, hint: t.aiKey.hint, addedBy: t.aiKey.addedBy, addedAt: t.aiKey.addedAt, active: t.aiKey.active }).from(t.aiKey).where(eq(t.aiKey.orgId, orgId));
    return rows.flatMap((r) => (isProvider(r.provider) ? [{ ...r, provider: r.provider }] : []));
  }
}

/** Reads: a company's sealed keys, for choosing Ask's model on the server. */
export class D1AiSecrets implements AiSecrets {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string): Promise<AiConnection[]> {
    const rows = await this.db.select().from(t.aiKey).where(eq(t.aiKey.orgId, orgId));
    return rows.flatMap((r) => (isProvider(r.provider) ? [{ ...r, provider: r.provider }] : []));
  }
}

/** Writes: save, remove and choose a company's AI connection. */
export class D1AiKeyWriter implements AiKeyWriter {
  constructor(private readonly db: Db) {}
  async connect(c: AiConnection) {
    await this.db
      .insert(t.aiKey)
      .values(c)
      .onConflictDoUpdate({ target: [t.aiKey.orgId, t.aiKey.provider], set: { sealed: c.sealed, hint: c.hint, addedBy: c.addedBy, addedAt: c.addedAt, active: c.active } });
  }
  async remove(orgId: string, provider: AiProvider) {
    await this.db.delete(t.aiKey).where(and(eq(t.aiKey.orgId, orgId), eq(t.aiKey.provider, provider)));
  }
  async choose(orgId: string, provider: AiProvider) {
    await this.db.batch([
      this.db.update(t.aiKey).set({ active: false }).where(eq(t.aiKey.orgId, orgId)),
      this.db.update(t.aiKey).set({ active: true }).where(and(eq(t.aiKey.orgId, orgId), eq(t.aiKey.provider, provider))),
    ]);
  }
}
