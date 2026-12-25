/**
 * What spirits cost, followed through the ledger: grain into a batch, the batch into its cuts,
 * those into barrels and tanks, and tanks into bottles. Proof gallons lost along the way leave
 * their cost behind on what is left, which is how the angels' share ends up in the bottle price.
 */
import { type LedgerEvent, monthOf, reversedIds } from "../ledger/model";
import type { Batch, Sku } from "../plant/model";
import { MATERIALS, type MaterialId, excise } from "../reports/model";
import type { CustomerKind, Invoice } from "../sales/model";

/** A price paid, in dollars per unit, from a month on. */
export type CostRate = { key: string; dollars: number; from: string };

export const barrelKey = (kind: "new" | "used") => `barrel:${kind}`;
export const materialKey = (m: MaterialId) => `material:${m}`;
export const packKey = (skuId: string) => `pack:${skuId}`;
/** Labor, energy and overhead for a proof gallon off the still. */
export const PROCESS = "process";
/** What a proof gallon already on hand was worth when the ledger started. */
export const OPENING = "opening";

export function rateAt(rates: CostRate[], key: string, month: string): number | null {
  const mine = rates.filter((r) => r.key === key && r.from <= month).sort((a, b) => b.from.localeCompare(a.from));
  return mine[0]?.dollars ?? null;
}

/** What a price is called on screen. */
export function rateName(key: string, skus: Sku[]): string {
  const [kind, id] = [key.split(":")[0], key.slice(key.indexOf(":") + 1)];
  if (kind === "material") return `${MATERIALS[id as MaterialId]?.label ?? id}, per ${MATERIALS[id as MaterialId]?.unit === "gal" ? "gallon" : "pound"}`;
  if (kind === "barrel") return id === "new" ? "A new barrel" : "A used barrel";
  if (kind === "pack") return `Bottle, closure and label for ${skus.find((s) => s.id === id)?.name ?? "a product"}`;
  return key === PROCESS ? "Labor, energy and overhead, per proof gallon distilled" : "Spirits on hand when you started, per proof gallon";
}

/** Money with what it is still missing: prices nobody set, by key, and work that names no source. */
export type Cost = { cents: number; missing: Set<string> };
type Pool = Cost & { pg: number; units: number };

export type BatchCost = Cost & { batchId: string; proofGallons: number };
export type BottlingCost = Cost & { eventId: string; skuId: string; facilityId: string; at: Date; units: number };
export type SoldCost = Cost & { event: LedgerEvent; units: number };
export type CostBook = {
  batches: BatchCost[];
  bottlings: BottlingCost[];
  sold: SoldCost[];
  /** What each tank, barrel and stock of bottles holds now, and what it cost. */
  holding: Map<string, Pool>;
};

/** Used in `missing` when a still run names no mash, so its materials are unknown. */
export const NO_BATCH = "still run without a mash";
/** Used in `missing` when a mash was logged without what went into it. */
export const NO_MATERIALS = "mash without its grain";

export function costBook(events: LedgerEvent[], rates: CostRate[]): CostBook {
  const undone = reversedIds(events);
  const live = events.filter((e) => e.type !== "reversal" && !undone.has(e.id)).sort((a, b) => a.happenedAt.getTime() - b.happenedAt.getTime() || a.recordedAt.getTime() - b.recordedAt.getTime());
  const out: CostBook = { batches: [], bottlings: [], sold: [], holding: new Map() };
  const pool = (holder: string): Pool => {
    const p = out.holding.get(holder) ?? { cents: 0, missing: new Set<string>(), pg: 0, units: 0 };
    out.holding.set(holder, p);
    return p;
  };
  const addRate = (c: Cost, key: string, times: number, e: LedgerEvent) => {
    const r = rateAt(rates, key, monthOf(e.happenedAt));
    if (r === null) c.missing.add(key);
    else c.cents += r * times * 100;
  };

  const batches = new Map<string, Cost>();
  const distilled = new Map<string, number>();
  for (const e of live) {
    if (e.type === "mashed" && e.batchId) {
      const c: Cost = { cents: 0, missing: new Set() };
      const used = Object.entries((e.data?.materials ?? {}) as Record<string, number>);
      if (!used.length) c.missing.add(NO_MATERIALS);
      for (const [m, amount] of used) addRate(c, materialKey(m as MaterialId), amount, e);
      batches.set(e.batchId, c);
    }
    if (e.type === "distilled" && e.batchId) distilled.set(e.batchId, (distilled.get(e.batchId) ?? 0) + e.proofGallons);
  }

  const held = new Set<string>();
  for (const e of live) {
    if (e.proofGallons <= 0 && !e.units) continue;
    if (e.type === "gauged" || e.type === "mashed" || e.type === "reading") continue;
    const moving: Cost = { cents: 0, missing: new Set() };
    if (e.fromHolder) {
      const from = pool(e.fromHolder);
      if (e.type === "loss") {
        // The cost stays on what is left. With nothing left, it goes with the spirit.
        from.pg -= e.proofGallons;
        if (from.pg <= 0.05 && !from.units) Object.assign(from, { pg: 0, cents: 0, missing: new Set() });
        continue;
      }
      const share = from.units > 0 && e.units ? Math.min(1, e.units / from.units) : from.pg > 0 ? Math.min(1, e.proofGallons / from.pg) : 0;
      moving.cents = from.cents * share;
      for (const m of from.missing) moving.missing.add(m);
      from.cents -= moving.cents;
      from.pg = Math.max(0, from.pg - e.proofGallons);
      if (from.units) from.units = Math.max(0, from.units - e.units);
      if (from.pg <= 0.05 && !from.units) Object.assign(from, { pg: 0, cents: 0, missing: new Set() });
    }
    if (e.type === "distilled") {
      const batch = e.batchId ? batches.get(e.batchId) : undefined;
      if (batch && e.batchId) {
        moving.cents += (batch.cents * e.proofGallons) / (distilled.get(e.batchId) || 1);
        for (const m of batch.missing) moving.missing.add(m);
      } else moving.missing.add(NO_BATCH);
      addRate(moving, PROCESS, e.proofGallons, e);
    }
    if (e.type === "opening") addRate(moving, OPENING, e.proofGallons, e);
    if (e.type === "barrel_filled") {
      const said = e.data?.cooperage;
      addRate(moving, barrelKey(said === "used" || (said !== "new" && held.has(e.toHolder ?? "")) ? "used" : "new"), 1, e);
    }
    if (e.type === "bottled" && e.skuId) {
      addRate(moving, packKey(e.skuId), e.units, e);
      out.bottlings.push({ ...moving, missing: new Set(moving.missing), eventId: e.id, skuId: e.skuId, facilityId: e.facilityId, at: e.happenedAt, units: e.units });
    }
    if (e.type === "removed_taxpaid") out.sold.push({ ...moving, event: e, units: e.units });
    if (!e.toHolder) continue;
    held.add(e.toHolder);
    const to = pool(e.toHolder);
    to.cents += moving.cents;
    to.pg += e.proofGallons;
    if (e.toHolder.startsWith("cases:")) to.units += e.units;
    for (const m of moving.missing) to.missing.add(m);
  }

  for (const [batchId, c] of batches) {
    const pg = distilled.get(batchId) ?? 0;
    const run = live.filter((e) => e.type === "distilled" && e.batchId === batchId);
    const total: BatchCost = { batchId, cents: c.cents, missing: new Set(c.missing), proofGallons: pg };
    for (const e of run) addRate(total, PROCESS, e.proofGallons, e);
    out.batches.push(total);
  }
  return out;
}

/** What the bottles that left bond in a month cost. Null when none left. */
export function monthlyCost(book: CostBook, facilityId: string, month: string): { cogsCents: number; complete: boolean } | null {
  const sold = book.sold.filter((s) => s.event.facilityId === facilityId && monthOf(s.event.happenedAt) === month);
  if (!sold.length) return null;
  return { cogsCents: Math.round(sold.reduce((n, s) => n + s.cents, 0)), complete: sold.every((s) => s.missing.size === 0) };
}

// ---------- margin ----------

/** Bottles sold and what came in for them. */
export type Sale = { skuId: string; channel: string; units: number; cents: number; on: string; invoiceId: string | null };

const CHANNELS: Record<CustomerKind, string> = { distributor: "Distributors", retailer: "Shops", restaurant: "Restaurants and bars", consumer: "Consumers" };

export function invoiceSales(invoices: Invoice[], kindOf: Map<string, CustomerKind>): Sale[] {
  return invoices
    .filter((i) => i.status === "issued" || i.status === "paid")
    .flatMap((i) => i.lines.flatMap((l) => (l.skuId ? [{ skuId: l.skuId, channel: CHANNELS[kindOf.get(i.customerId) ?? "consumer"], units: l.qty, cents: Math.round(l.qty * l.unitCents), on: i.issuedOn, invoiceId: i.id }] : [])));
}

export type MarginRow = { skuId: string; channel: string; units: number; revenueCents: number; costCents: number; exciseCents: number; marginCents: number; missing: Set<string> };

/** Sales less cost of goods and federal excise, by product and channel. Each sale uses the cost of its own bottles where the ledger links them. */
export function margins(sales: Sale[], book: CostBook, skus: Sku[]): MarginRow[] {
  const rows = new Map<string, MarginRow>();
  for (const s of sales) {
    const sku = skus.find((x) => x.id === s.skuId);
    if (!sku) continue;
    const mine = book.sold.filter((x) => x.event.skuId === s.skuId);
    const linked = s.invoiceId ? mine.filter((x) => x.event.data?.invoiceId === s.invoiceId) : [];
    // Without a link (a sale from the tasting-room shelf) the bottles cost what this product's removals did on average.
    const from = linked.length ? linked : mine;
    const units = from.reduce((n, x) => n + x.units, 0);
    const key = `${s.skuId}|${s.channel}`;
    const row = rows.get(key) ?? { skuId: s.skuId, channel: s.channel, units: 0, revenueCents: 0, costCents: 0, exciseCents: 0, marginCents: 0, missing: new Set<string>() };
    rows.set(key, row);
    row.units += s.units;
    row.revenueCents += s.cents;
    if (units) row.costCents += (from.reduce((n, x) => n + x.cents, 0) / units) * s.units;
    else row.missing.add("no taxpaid removal");
    for (const x of from) for (const m of x.missing) row.missing.add(m);
    const pg = from.length && units ? (from.reduce((n, x) => n + x.event.proofGallons, 0) / units) * s.units : 0;
    row.exciseCents += excise(pg, 0, new Date(`${s.on}T12:00:00Z`)) * 100;
  }
  for (const r of rows.values()) {
    r.costCents = Math.round(r.costCents);
    r.exciseCents = Math.round(r.exciseCents);
    r.marginCents = r.revenueCents - r.costCents - r.exciseCents;
  }
  return [...rows.values()].sort((a, b) => b.revenueCents - a.revenueCents);
}

/** Cost per bottle over a product's last runs, weighted by bottles. */
export function bottleCost(book: CostBook, skuId: string, runs = 3): (Cost & { perBottle: number; runs: number }) | null {
  const mine = book.bottlings.filter((b) => b.skuId === skuId).slice(-runs);
  const units = mine.reduce((n, b) => n + b.units, 0);
  if (!units) return null;
  const cents = mine.reduce((n, b) => n + b.cents, 0);
  return { cents, perBottle: cents / units, runs: mine.length, missing: new Set(mine.flatMap((b) => [...b.missing])) };
}

export const batchName = (batches: Batch[], id: string) => batches.find((b) => b.id === id);
