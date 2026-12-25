import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { type CostRate, type Sale, costBook, monthlyCost } from "../../core/costs/model";
import type { CostRateWriter } from "../../core/costs/ports";
import type { CostRateReader, TillSales } from "../../core/costs/queries";
import type { MonthlyCosts } from "../../core/quickbooks/ports";
import type { Order, PriceList } from "../../core/orders/model";
import type { OrderWriter, PriceListWriter } from "../../core/orders/ports";
import type { OrderReader } from "../../core/orders/queries";
import { costRate, customer, priceList, salesOrder, squareItem, squareOrder } from "../../db/schema";
import { D1LedgerReader } from "./distillery";

type Db = DrizzleD1Database;

/** Query: orders and price lists. */
export class D1OrderReader implements OrderReader {
  constructor(private readonly db: Db) {}
  async orders(orgId: string): Promise<Order[]> {
    return this.db.select().from(salesOrder).where(eq(salesOrder.orgId, orgId)).orderBy(desc(salesOrder.number));
  }
  async priceLists(orgId: string): Promise<PriceList[]> {
    return this.db.select().from(priceList).where(eq(priceList.orgId, orgId)).orderBy(asc(priceList.name));
  }
}

/** Writes: orders. Only an open one changes. */
export class D1OrderWriter implements OrderWriter {
  constructor(private readonly db: Db) {}
  async add(o: Order) {
    await this.db.insert(salesOrder).values(o);
  }
  async replace(o: Order) {
    await this.db
      .update(salesOrder)
      .set({ facilityId: o.facilityId, customerId: o.customerId, orderedOn: o.orderedOn, wantedOn: o.wantedOn, lines: o.lines, notes: o.notes })
      .where(and(eq(salesOrder.orgId, o.orgId), eq(salesOrder.id, o.id), eq(salesOrder.status, "open")));
  }
  async settle(orgId: string, id: string, how: Parameters<OrderWriter["settle"]>[2]) {
    await this.db.update(salesOrder).set(how).where(and(eq(salesOrder.orgId, orgId), eq(salesOrder.id, id), eq(salesOrder.status, "open")));
  }
}

/** Writes: price lists and who buys from them. */
export class D1PriceListWriter implements PriceListWriter {
  constructor(private readonly db: Db) {}
  async keep(l: PriceList) {
    await this.db.insert(priceList).values(l).onConflictDoUpdate({ target: priceList.id, set: { name: l.name, prices: l.prices }, setWhere: eq(priceList.orgId, l.orgId) });
  }
  async assign(orgId: string, customerId: string, listId: string | null) {
    await this.db.update(customer).set({ priceListId: listId }).where(and(eq(customer.orgId, orgId), eq(customer.id, customerId)));
  }
}

/** Query: what a company pays for things. */
export class D1CostRateReader implements CostRateReader {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string): Promise<CostRate[]> {
    return this.db.select({ key: costRate.key, from: costRate.from, dollars: costRate.dollars }).from(costRate).where(eq(costRate.orgId, orgId));
  }
}

/** Writes: what a company pays for things. */
export class D1CostRateWriter implements CostRateWriter {
  constructor(private readonly db: Db) {}
  async set(orgId: string, rates: CostRate[]) {
    // Four values a row; D1 takes 100 in one statement.
    for (let i = 0; i < rates.length; i += 20)
      await this.db
        .insert(costRate)
        .values(rates.slice(i, i + 20).map((r) => ({ ...r, orgId })))
        .onConflictDoUpdate({ target: [costRate.orgId, costRate.key, costRate.from], set: { dollars: sql`excluded.dollars` } });
  }
}

/** Query: bottles sold through Square, priced from the item each line was matched to. */
export class D1TillSales implements TillSales {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string): Promise<Sale[]> {
    const [orders, items] = await Promise.all([
      this.db.select({ on: squareOrder.soldOn, lines: squareOrder.lines }).from(squareOrder).where(and(eq(squareOrder.orgId, orgId), eq(squareOrder.state, "COMPLETED"))),
      this.db.select({ id: squareItem.variationId, cents: squareItem.priceCents }).from(squareItem).where(eq(squareItem.orgId, orgId)),
    ]);
    const price = new Map(items.map((i) => [i.id, i.cents]));
    return orders.flatMap((o) =>
      o.lines.flatMap((l): Sale[] => {
        const cents = l.variationId ? price.get(l.variationId) : null;
        if (l.target?.kind !== "bottle" || cents === null || cents === undefined) return [];
        const units = l.kind === "return" ? -l.qty : l.qty;
        return [{ skuId: l.target.skuId, channel: "Tasting room", units, cents: Math.round(units * cents), on: o.on, invoiceId: null }];
      }),
    );
  }
}

/** Query: a month's cost of goods, for the books. */
export class D1MonthlyCosts implements MonthlyCosts {
  constructor(private readonly db: Db) {}
  async forMonth(orgId: string, facilityId: string, month: string) {
    const [events, rates] = await Promise.all([new D1LedgerReader(this.db).forOrg(orgId), new D1CostRateReader(this.db).forOrg(orgId)]);
    return monthlyCost(costBook(events, rates), facilityId, month);
  }
}
