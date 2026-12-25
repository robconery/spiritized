import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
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

/**
 * Writes: one order and the stock rows it makes, in one transaction. The first statement takes
 * the order's claim only when this version isn't older than the stored one. Every statement
 * after it does nothing unless the claim is ours, so an old notice arriving late can't undo a newer one.
 */
export class D1OrderBook implements OrderBook {
  constructor(private readonly db: Db) {}
  async book({ order: o, claim, shelf, pos }: { order: BookedOrder; claim: string; shelf: ShelfMove[]; pos: PosSale[] }) {
    const ours = sql`exists (select 1 from square_order where org_id = ${o.orgId} and order_id = ${o.orderId} and claim = ${claim})`;
    const [from, to] = [`sq:${o.orderId}:`, `sq:${o.orderId};`];
    await this.db.batch([
      this.db.run(sql`
        insert into square_order (org_id, order_id, version, state, facility_id, mode, sold_on, booked_on, lines, waiting, claim, seen_at)
        values (${o.orgId}, ${o.orderId}, ${o.version}, ${o.state}, ${o.facilityId}, ${o.mode}, ${o.soldOn}, ${o.bookedOn}, ${JSON.stringify(o.lines)}, ${o.waiting}, ${claim}, ${o.seenAt.getTime()})
        on conflict (org_id, order_id) do update set version = excluded.version, state = excluded.state, lines = excluded.lines, waiting = excluded.waiting, claim = excluded.claim, seen_at = excluded.seen_at
        where excluded.version >= square_order.version`),
      this.db.run(sql`delete from shelf_move where org_id = ${o.orgId} and order_id = ${o.orderId} and ${ours}`),
      this.db.run(sql`delete from pos_sale where org_id = ${o.orgId} and id >= ${from} and id < ${to} and ${ours}`),
      ...shelf.map((r) =>
        this.db.run(sql`
          insert into shelf_move (org_id, id, facility_id, sku_id, kind, units, ml, happened_on, order_id, note, recorded_by, created_at)
          select ${r.orgId}, ${r.id}, ${r.facilityId}, ${r.skuId}, ${r.kind}, ${r.units}, ${r.ml}, ${r.happenedOn}, ${r.orderId}, ${r.note}, ${r.recordedBy}, ${r.createdAt.getTime()} where ${ours}`),
      ),
      ...pos.map((r) =>
        this.db.run(sql`
          insert into pos_sale (id, org_id, facility_id, sold_on, sku_id, units, channel, imported_at)
          select ${r.id}, ${r.orgId}, ${r.facilityId}, ${r.soldOn}, ${r.skuId}, ${r.units}, ${r.channel}, ${r.importedAt.getTime()} where ${ours}`),
      ),
    ] as unknown as Statements);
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
