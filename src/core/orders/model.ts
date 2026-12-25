/** Orders from distributors, shops and bars: priced from a list, with stock kept by lot until delivery. */
import { InvalidEntry, type LedgerEvent, reversedIds } from "../ledger/model";
import type { Sku } from "../plant/model";

export type LotShare = { lotId: string; units: number };
export type OrderLine = { skuId: string; units: number; unitCents: number; lots: LotShare[] };
export type OrderStatus = "open" | "delivered" | "cancelled";
export type Order = {
  id: string;
  orgId: string;
  facilityId: string;
  number: number;
  customerId: string;
  orderedOn: string;
  /** The day the customer wants it. */
  wantedOn: string | null;
  status: OrderStatus;
  lines: OrderLine[];
  notes: string | null;
  createdBy: string;
  createdAt: Date;
  deliveredOn: string | null;
  invoiceId: string | null;
};

/** Prices per bottle for a group of customers. A product left out sells at its own price. */
export type PriceList = { id: string; orgId: string; name: string; prices: Record<string, number> };

export function priceFor(sku: Sku, list: PriceList | undefined): number {
  return list?.prices[sku.id] ?? sku.priceCents;
}

/** One bottling run's bottles, still in bond. */
export type Lot = { id: string; code: string; skuId: string; facilityId: string; bottledAt: Date; made: number; left: number; reserved: number; free: number };

const CASES = /^cases:([^:]+):(.+)$/;

/**
 * Every lot with what is left of it and what open orders hold. Each bottling run is a lot, and so
 * is an opening count. Bottles that left without naming a lot came from the oldest one.
 */
export function lotsOf(events: LedgerEvent[], skus: Sku[], orders: Order[]): Lot[] {
  const undone = reversedIds(events);
  const live = events.filter((e) => e.type !== "reversal" && !undone.has(e.id) && e.units > 0).sort((a, b) => a.happenedAt.getTime() - b.happenedAt.getTime() || a.recordedAt.getTime() - b.recordedAt.getTime());
  const codes = new Map(skus.map((s) => [s.id, s.code]));
  const seen = new Map<string, number>();
  const lots: Lot[] = [];
  for (const e of live) {
    const m = CASES.exec(e.toHolder ?? "");
    if (!m) continue;
    const base = `${codes.get(m[2]) ?? "?"}-${e.happenedAt.toISOString().slice(2, 10).replaceAll("-", "")}`;
    const nth = (seen.get(base) ?? 0) + 1;
    seen.set(base, nth);
    lots.push({ id: e.id, code: nth > 1 ? `${base}-${nth}` : base, skuId: m[2], facilityId: m[1], bottledAt: e.happenedAt, made: e.units, left: e.units, reserved: 0, free: 0 });
  }
  const byId = new Map(lots.map((l) => [l.id, l]));
  for (const e of live) {
    const m = CASES.exec(e.fromHolder ?? "");
    if (!m) continue;
    let units = e.units;
    for (const s of (e.data?.lots as LotShare[] | undefined) ?? []) {
      const lot = byId.get(s.lotId);
      if (!lot) continue;
      const n = Math.min(lot.left, s.units, units);
      lot.left -= n;
      units -= n;
    }
    for (const lot of lots.filter((l) => l.skuId === m[2] && l.facilityId === m[1])) {
      const n = Math.min(lot.left, units);
      lot.left -= n;
      units -= n;
    }
  }
  for (const o of orders.filter((x) => x.status === "open"))
    for (const s of o.lines.flatMap((l) => l.lots)) {
      const lot = byId.get(s.lotId);
      if (lot) lot.reserved += s.units;
    }
  for (const l of lots) l.free = Math.max(0, l.left - l.reserved);
  return lots;
}

export const freeUnits = (lots: Lot[], facilityId: string, skuId: string) => lots.filter((l) => l.facilityId === facilityId && l.skuId === skuId).reduce((s, l) => s + l.free, 0);

/** Takes bottles from the free lots, oldest first, or from the one lot a person picked. Lowers what is free. */
export function reserve(lots: Lot[], want: { facilityId: string; sku: Sku; units: number; lotId?: string | null }): LotShare[] {
  const mine = lots.filter((l) => l.facilityId === want.facilityId && l.skuId === want.sku.id && (!want.lotId || l.id === want.lotId));
  const free = mine.reduce((s, l) => s + l.free, 0);
  if (free < want.units) {
    const lot = want.lotId ? mine[0]?.code : null;
    throw new InvalidEntry(`Only ${free} bottle${free === 1 ? "" : "s"} of ${want.sku.name} ${free === 1 ? "is" : "are"} free${lot ? ` in lot ${lot}` : ""}.`);
  }
  const out: LotShare[] = [];
  let left = want.units;
  for (const l of mine) {
    const n = Math.min(l.free, left);
    if (!n) continue;
    l.free -= n;
    left -= n;
    out.push({ lotId: l.id, units: n });
  }
  return out;
}

export const orderTotal = (o: Pick<Order, "lines">) => o.lines.reduce((s, l) => s + l.units * l.unitCents, 0);
export const orderNumber = (n: number) => `SO-${String(n).padStart(4, "0")}`;
