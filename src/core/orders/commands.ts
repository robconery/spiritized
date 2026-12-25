import type { Actor, RecordEntry } from "../floor/commands";
import { removalEvent } from "../floor/model";
import { InvalidEntry } from "../ledger/model";
import type { LedgerReader } from "../ledger/queries";
import { cleanName } from "../plant/model";
import type { PlantReader } from "../plant/queries";
import { InvoiceLocked, addDays } from "../sales/model";
import type { InvoiceWriter } from "../sales/ports";
import type { SalesReader } from "../sales/queries";
import type { Clock, IdGen } from "../shared/ports";
import { must } from "../tenancy/model";
import { type Order, type OrderLine, lotsOf, orderNumber, priceFor, reserve } from "./model";
import type { OrderWriter, PriceListWriter } from "./ports";
import type { OrderReader } from "./queries";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
type Reads = { orders: OrderReader; sales: SalesReader; plant: PlantReader; ledger: LedgerReader };
/** A line as typed. Without a price, the customer's list decides; without a lot, the oldest bottles go first. */
export type OrderLineInput = { skuId: string; units: number; unitCents: number | null; lotId: string | null };

/** Writes or changes an open order and keeps its bottles by lot, so nobody else can sell them. */
export class SaveOrder {
  constructor(private readonly d: Reads & { writer: OrderWriter; ids: IdGen; clock: Clock }) {}

  async execute(input: { who: Actor; id: string | null; facilityId: string; customerId: string; orderedOn: string; wantedOn: string | null; lines: OrderLineInput[]; notes: string | null }): Promise<string> {
    must(input.who, "invoice");
    const { orgId } = input.who;
    const [orders, lists, customers, plant, events] = await Promise.all([this.d.orders.orders(orgId), this.d.orders.priceLists(orgId), this.d.sales.customers(orgId), this.d.plant.forOrg(orgId), this.d.ledger.forOrg(orgId)]);
    const customer = customers.find((c) => c.id === input.customerId);
    if (!customer) throw new InvalidEntry("Pick a customer.");
    if (!plant.facilities.some((f) => f.id === input.facilityId)) throw new InvalidEntry("Pick the facility the bottles leave from.");
    if (!DAY.test(input.orderedOn)) throw new InvalidEntry("Pick the order date.");
    if (input.wantedOn && !DAY.test(input.wantedOn)) throw new InvalidEntry("The delivery date doesn't look right.");
    const old = input.id ? orders.find((o) => o.id === input.id) : null;
    if (input.id && !old) throw new InvalidEntry("That order wasn't found.");
    if (old && old.status !== "open") throw new InvoiceLocked(`${orderNumber(old.number)} is ${old.status}. It can't be changed.`);
    const list = lists.find((l) => l.id === customer.priceListId);
    const lots = lotsOf(events, plant.skus, orders.filter((o) => o.id !== old?.id));
    const lines: OrderLine[] = [];
    for (const l of input.lines.filter((x) => x.skuId || x.units)) {
      const sku = plant.skus.find((s) => s.id === l.skuId);
      if (!sku) throw new InvalidEntry("Pick a product on every line.");
      if (!Number.isInteger(l.units) || l.units <= 0) throw new InvalidEntry(`How many bottles of ${sku.name}?`);
      if (l.unitCents !== null && !(l.unitCents >= 0)) throw new InvalidEntry(`The price for ${sku.name} can't be negative.`);
      lines.push({ skuId: sku.id, units: l.units, unitCents: l.unitCents ?? priceFor(sku, list), lots: reserve(lots, { facilityId: input.facilityId, sku, units: l.units, lotId: l.lotId }) });
    }
    if (!lines.length) throw new InvalidEntry("Add at least one product.");
    const base = { facilityId: input.facilityId, customerId: customer.id, orderedOn: input.orderedOn, wantedOn: input.wantedOn, lines, notes: input.notes?.trim() || null };
    if (old) {
      await this.d.writer.replace({ ...old, ...base });
      return old.id;
    }
    const id = `o_${this.d.ids.next()}`;
    const number = orders.reduce((m, o) => Math.max(m, o.number), 100) + 1;
    await this.d.writer.add({ id, orgId, number, status: "open", createdBy: input.who.name, createdAt: this.d.clock.now(), deliveredOn: null, invoiceId: null, ...base });
    return id;
  }
}

/** Cancels an open order. Its bottles are free again. */
export class CancelOrder {
  constructor(private readonly d: { orders: OrderReader; writer: OrderWriter }) {}

  async execute(input: { who: Actor; id: string }): Promise<void> {
    must(input.who, "invoice");
    const o = (await this.d.orders.orders(input.who.orgId)).find((x) => x.id === input.id);
    if (!o) throw new InvalidEntry("That order wasn't found.");
    if (o.status !== "open") throw new InvoiceLocked(`${orderNumber(o.number)} is already ${o.status}.`);
    await this.d.writer.settle(input.who.orgId, o.id, { status: "cancelled" });
  }
}

/**
 * Marks an order delivered. Its bottles leave bond taxpaid from the lots kept for it, and an issued
 * invoice is written. Ids come from the order, so a try that stopped halfway finishes on the next.
 */
export class DeliverOrder {
  constructor(private readonly d: Reads & { writer: OrderWriter; invoices: InvoiceWriter; record: RecordEntry; clock: Clock }) {}

  async execute(input: { who: Actor; id: string; deliveredOn: string }): Promise<string> {
    must(input.who, "invoice");
    const { orgId } = input.who;
    const [orders, customers, invoices, plant, events] = await Promise.all([this.d.orders.orders(orgId), this.d.sales.customers(orgId), this.d.sales.invoices(orgId), this.d.plant.forOrg(orgId), this.d.ledger.forOrg(orgId)]);
    const o = orders.find((x) => x.id === input.id);
    if (!o) throw new InvalidEntry("That order wasn't found.");
    if (o.status !== "open") throw new InvoiceLocked(`${orderNumber(o.number)} is already ${o.status}.`);
    if (!DAY.test(input.deliveredOn)) throw new InvalidEntry("Pick the day it was delivered.");
    const now = this.d.clock.now();
    const noon = new Date(`${input.deliveredOn}T18:00:00.000Z`);
    if (noon.getTime() > now.getTime() + 86_400_000) throw new InvalidEntry("That date is in the future.");
    const invoiceId = `i_${o.id}`;
    const earlier = invoices.find((i) => i.id === invoiceId);
    const number = earlier?.number ?? invoices.reduce((m, i) => Math.max(m, i.number), 1000) + 1;
    const posted = new Set(events.map((e) => e.id));
    // Bottles kept for this order come first; a lot that ran short meanwhile is made up from the others.
    const lots = lotsOf(events, plant.skus, orders.filter((x) => x.id !== o.id));
    const removals = o.lines.flatMap((l, n) => {
      const id = `${o.id}:out${n}`;
      const sku = plant.skus.find((s) => s.id === l.skuId);
      if (!sku) throw new InvalidEntry("One of the products no longer exists.");
      if (posted.has(id)) return [];
      const shares = this.shares(l, o, lots, sku);
      return [removalEvent({ id, facilityId: o.facilityId, at: noon > now ? now : noon, sku, units: l.units, channel: "invoice", note: `Order ${orderNumber(o.number)}`, data: { orderId: o.id, invoiceId, lots: shares } })];
    });
    await this.d.record.execute({ who: input.who, events: removals });
    if (!earlier) {
      const terms = customers.find((c) => c.id === o.customerId)?.terms ?? 0;
      const names = new Map(plant.skus.map((s) => [s.id, `${s.name} ${s.sizeMl} mL`]));
      await this.d.invoices.add({
        id: invoiceId, orgId, facilityId: o.facilityId, number, customerId: o.customerId, issuedOn: input.deliveredOn, dueOn: addDays(input.deliveredOn, terms), status: "issued",
        lines: o.lines.map((l) => ({ skuId: l.skuId, description: names.get(l.skuId) ?? "Bottles", qty: l.units, unitCents: l.unitCents })),
        notes: o.notes, removeTaxpaid: true, createdBy: input.who.name, createdAt: now, paidOn: null,
      });
    }
    await this.d.writer.settle(orgId, o.id, { status: "delivered", deliveredOn: input.deliveredOn, invoiceId });
    return invoiceId;
  }

  private shares(l: OrderLine, o: Order, lots: ReturnType<typeof lotsOf>, sku: Parameters<typeof reserve>[1]["sku"]) {
    const out = new Map<string, number>();
    let short = l.units;
    for (const s of l.lots) {
      const lot = lots.find((x) => x.id === s.lotId);
      const n = Math.min(lot?.free ?? 0, s.units);
      if (!lot || !n) continue;
      lot.free -= n;
      short -= n;
      out.set(lot.id, n);
    }
    if (short > 0) for (const s of reserve(lots, { facilityId: o.facilityId, sku, units: short })) out.set(s.lotId, (out.get(s.lotId) ?? 0) + s.units);
    return [...out].map(([lotId, units]) => ({ lotId, units }));
  }
}

/** Writes a price list. */
export class SavePriceList {
  constructor(private readonly d: { orders: OrderReader; plant: PlantReader; writer: PriceListWriter; ids: IdGen }) {}

  async execute(input: { who: Actor; id: string | null; name: string; prices: Record<string, number | null> }): Promise<string> {
    must(input.who, "invoice");
    const [lists, plant] = await Promise.all([this.d.orders.priceLists(input.who.orgId), this.d.plant.forOrg(input.who.orgId)]);
    if (input.id && !lists.some((l) => l.id === input.id)) throw new InvalidEntry("That price list wasn't found.");
    const prices: Record<string, number> = {};
    for (const s of plant.skus) {
      const cents = input.prices[s.id];
      if (cents === null || cents === undefined) continue;
      if (!Number.isFinite(cents) || cents < 0) throw new InvalidEntry(`The price for ${s.name} must be zero or more.`);
      prices[s.id] = Math.round(cents);
    }
    const id = input.id ?? `pl_${this.d.ids.next()}`;
    await this.d.writer.keep({ id, orgId: input.who.orgId, name: cleanName(input.name, "price list"), prices });
    return id;
  }
}

/** Puts a customer on a price list, or back on the products' own prices. */
export class AssignPriceList {
  constructor(private readonly d: { orders: OrderReader; sales: SalesReader; writer: PriceListWriter }) {}

  async execute(input: { who: Actor; customerId: string; listId: string | null }): Promise<void> {
    must(input.who, "invoice");
    const [lists, customers] = await Promise.all([this.d.orders.priceLists(input.who.orgId), this.d.sales.customers(input.who.orgId)]);
    if (!customers.some((c) => c.id === input.customerId)) throw new InvalidEntry("That customer wasn't found.");
    if (input.listId && !lists.some((l) => l.id === input.listId)) throw new InvalidEntry("That price list wasn't found.");
    await this.d.writer.assign(input.who.orgId, input.customerId, input.listId);
  }
}
