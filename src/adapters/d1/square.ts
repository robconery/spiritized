import { type SQL, and, asc, desc, eq, gt, gte, inArray, lt, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { PosSale } from "../../core/agents/model";
import type { SaleMode, SquareItem, SquareLocation, Target } from "../../core/square/model/mapping";
import type { BookedOrder } from "../../core/square/model/sales";
import type { ShelfMove } from "../../core/square/model/shelf";
import type { OrderBook, ShelfWriter, SquareSetupWriter } from "../../core/square/ports";
import type { BookedOrders, ShelfReader, SquareSetupReader } from "../../core/square/queries";
import * as t from "../../db/schema";

type Db = DrizzleD1Database<Record<string, never>>;
type Statements = [never, ...never[]];
const chunks = <T>(rows: T[], size: number) => Array.from({ length: Math.ceil(rows.length / size) }, (_, n) => rows.slice(n * size, n * size + size));

/** Reads: a company's Square locations, items and choices. */
export class D1SquareSetup implements SquareSetupReader {
  constructor(private readonly db: Db) {}
  async setup(orgId: string, merchantId: string) {
    const [row] = await this.db.select().from(t.squareSetup).where(and(eq(t.squareSetup.orgId, orgId), eq(t.squareSetup.merchantId, merchantId))).limit(1);
    return row ?? null;
  }
  async items(orgId: string, merchantId: string): Promise<SquareItem[]> {
    return this.db
      .select({ variationId: t.squareItem.variationId, name: t.squareItem.name, variation: t.squareItem.variation, sku: t.squareItem.sku, priceCents: t.squareItem.priceCents, target: t.squareItem.target })
      .from(t.squareItem)
      .where(and(eq(t.squareItem.orgId, orgId), eq(t.squareItem.merchantId, merchantId)))
      .orderBy(asc(t.squareItem.name), asc(t.squareItem.variation));
  }
}

/** Writes: what Square sells and the owner's choices. */
export class D1SquareSetupWriter implements SquareSetupWriter {
  constructor(private readonly db: Db) {}
  async readCatalog(i: { orgId: string; merchantId: string; locations: SquareLocation[]; items: Omit<SquareItem, "target">[]; at: Date }) {
    const { orgId, merchantId } = i;
    await this.db.batch([
      this.db
        .insert(t.squareSetup)
        .values({ orgId, merchantId, locations: i.locations, itemsReadAt: i.at })
        .onConflictDoUpdate({ target: [t.squareSetup.orgId, t.squareSetup.merchantId], set: { locations: i.locations, itemsReadAt: i.at } }),
      ...chunks(i.items, 12).map((rows) =>
        this.db
          .insert(t.squareItem)
          .values(rows.map((r) => ({ orgId, merchantId, ...r })))
          .onConflictDoUpdate({ target: [t.squareItem.orgId, t.squareItem.merchantId, t.squareItem.variationId], set: { name: sql`excluded.name`, variation: sql`excluded.variation`, sku: sql`excluded.sku`, priceCents: sql`excluded.price_cents` } }),
      ),
    ]);
  }
  async confirm(i: { orgId: string; merchantId: string; locations: SquareLocation[]; mode: SaleMode; startsOn: string; targets: { variationId: string; target: Target }[]; by: string; at: Date }) {
    await this.db.batch([
      this.db
        .update(t.squareSetup)
        // An earlier start date means going back for those sales, so the next pull starts over.
        .set({ locations: i.locations, mode: i.mode, startsOn: i.startsOn, confirmedAt: i.at, confirmedBy: i.by, pulledTo: null, deepPulledTo: null })
        .where(and(eq(t.squareSetup.orgId, i.orgId), eq(t.squareSetup.merchantId, i.merchantId))),
      ...i.targets.map((x) =>
        this.db
          .update(t.squareItem)
          .set({ target: x.target })
          .where(and(eq(t.squareItem.orgId, i.orgId), eq(t.squareItem.merchantId, i.merchantId), eq(t.squareItem.variationId, x.variationId))),
      ),
    ]);
  }
  async pulled(i: { orgId: string; merchantId: string; to: Date; deep: boolean }) {
    await this.db
      .update(t.squareSetup)
      .set({ pulledTo: i.to, ...(i.deep ? { deepPulledTo: i.to } : {}) })
      .where(and(eq(t.squareSetup.orgId, i.orgId), eq(t.squareSetup.merchantId, i.merchantId)));
  }
}

const toBooked = (r: typeof t.squareOrder.$inferSelect): BookedOrder => ({ orgId: r.orgId, orderId: r.orderId, version: r.version, state: r.state, facilityId: r.facilityId, mode: r.mode, soldOn: r.soldOn, bookedOn: r.bookedOn, lines: r.lines, waiting: r.waiting, seenAt: r.seenAt });

/** Reads: Square orders already on the books. */
export class D1BookedOrders implements BookedOrders {
  constructor(private readonly db: Db) {}
  async byId(orgId: string, orderIds: string[]) {
    // D1 takes 100 parameters a statement.
    const pages = await Promise.all(chunks([...new Set(orderIds)], 90).map((ids) => this.db.select().from(t.squareOrder).where(and(eq(t.squareOrder.orgId, orgId), inArray(t.squareOrder.orderId, ids)))));
    return pages.flat().map(toBooked);
  }
  async waiting(orgId: string, limit: number) {
    return (await this.db.select().from(t.squareOrder).where(and(eq(t.squareOrder.orgId, orgId), gt(t.squareOrder.waiting, 0))).orderBy(asc(t.squareOrder.soldOn)).limit(limit)).map(toBooked);
  }
  async recent(orgId: string, limit: number) {
    return (await this.db.select().from(t.squareOrder).where(eq(t.squareOrder.orgId, orgId)).orderBy(desc(t.squareOrder.soldOn), desc(t.squareOrder.seenAt)).limit(limit)).map(toBooked);
  }
}

// SQLite's insert with a condition is "insert ... select ... where". Drizzle writes the columns in
// the order schema.ts declares them, so the values below keep that order.
const addShelfRowIf = (db: Db, r: ShelfMove, when: SQL) =>
  db.insert(t.shelfMove).select(sql`select ${r.orgId}, ${r.id}, ${r.facilityId}, ${r.skuId}, ${r.kind}, ${r.units}, ${r.ml}, ${r.happenedOn}, ${r.orderId}, ${r.note}, ${r.recordedBy}, ${r.createdAt.getTime()} where ${when}`);
const addPosSaleIf = (db: Db, r: PosSale, when: SQL) =>
  db.insert(t.posSale).select(sql`select ${r.id}, ${r.orgId}, ${r.facilityId}, ${r.soldOn}, ${r.skuId}, ${r.units}, ${r.channel}, ${r.importedAt.getTime()} where ${when}`);

/**
 * Writes: one order and the stock rows it makes, in one transaction. The first statement takes
 * the order's claim only when this version isn't older than the stored one. Every statement
 * after it does nothing unless the claim is ours, so an old notice arriving late can't undo a newer one.
 */
export class D1OrderBook implements OrderBook {
  constructor(private readonly db: Db) {}
  async book({ order: o, claim, shelf, pos }: { order: BookedOrder; claim: string; shelf: ShelfMove[]; pos: PosSale[] }) {
    const ours = sql`exists (select 1 from square_order where org_id = ${o.orgId} and order_id = ${o.orderId} and claim = ${claim})`;
    const O = t.squareOrder;
    const latest = { version: o.version, state: o.state, lines: o.lines, waiting: o.waiting, claim, seenAt: o.seenAt };
    await this.db.batch([
      this.db
        .insert(O)
        .values({ orgId: o.orgId, orderId: o.orderId, facilityId: o.facilityId, mode: o.mode, soldOn: o.soldOn, bookedOn: o.bookedOn, ...latest })
        .onConflictDoUpdate({ target: [O.orgId, O.orderId], set: latest, setWhere: sql`excluded.version >= ${O.version}` }),
      this.db.delete(t.shelfMove).where(and(eq(t.shelfMove.orgId, o.orgId), eq(t.shelfMove.orderId, o.orderId), ours)),
      this.db.delete(t.posSale).where(and(eq(t.posSale.orgId, o.orgId), gte(t.posSale.id, `sq:${o.orderId}:`), lt(t.posSale.id, `sq:${o.orderId};`), ours)),
      ...shelf.map((r) => addShelfRowIf(this.db, r, ours)),
      ...pos.map((r) => addPosSaleIf(this.db, r, ours)),
    ]);
  }
}

/** Reads: what has left the tasting-room shelf. */
export class D1Shelf implements ShelfReader {
  constructor(private readonly db: Db) {}
  async totals(orgId: string) {
    return this.db
      .select({ facilityId: t.shelfMove.facilityId, skuId: t.shelfMove.skuId, units: sql<number>`sum(${t.shelfMove.units})`, ml: sql<number>`sum(${t.shelfMove.ml})` })
      .from(t.shelfMove)
      .where(eq(t.shelfMove.orgId, orgId))
      .groupBy(t.shelfMove.facilityId, t.shelfMove.skuId);
  }
  async recent(orgId: string, limit: number): Promise<ShelfMove[]> {
    return this.db.select().from(t.shelfMove).where(eq(t.shelfMove.orgId, orgId)).orderBy(desc(t.shelfMove.happenedOn), desc(t.shelfMove.createdAt)).limit(limit);
  }
  async bondPours(orgId: string, facilityId: string, skuId: string) {
    return this.db
      .select({ on: t.shelfMove.happenedOn, ml: t.shelfMove.ml })
      .from(t.shelfMove)
      .where(and(eq(t.shelfMove.orgId, orgId), eq(t.shelfMove.facilityId, facilityId), eq(t.shelfMove.skuId, skuId), eq(t.shelfMove.kind, "bond_pour")))
      .orderBy(asc(t.shelfMove.happenedOn));
  }
}

/** Writes: counts and opened bottles. A row already there is skipped. */
export class D1ShelfWriter implements ShelfWriter {
  constructor(private readonly db: Db) {}
  async add({ shelf, pos }: { shelf: ShelfMove[]; pos: PosSale[] }) {
    const statements = [...chunks(shelf, 8).map((rows) => this.db.insert(t.shelfMove).values(rows).onConflictDoNothing()), ...chunks(pos, 10).map((rows) => this.db.insert(t.posSale).values(rows).onConflictDoNothing())];
    if (statements.length) await this.db.batch(statements as unknown as Statements);
  }
}
