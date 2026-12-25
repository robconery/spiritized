/**
 * Square orders turned into stock. Each order's rows are worked out from the order as Square
 * has it now and replace whatever the order wrote before, so a repeated or late notice
 * changes nothing. A refund is an order of its own that points back at the sale.
 */
import type { PosSale } from "../../agents/model";
import { type Period, isLocked, statusOf } from "../../close/model";
import type { Sku } from "../../plant/model";
import type { SaleMode, SquareLocation, Target } from "./mapping";
import type { ShelfMove } from "./shelf";

/** An order as the Square adapter reads it. */
export type SquareOrder = {
  id: string;
  locationId: string;
  state: string;
  version: number;
  /** When it was paid; when it was made if Square doesn't say. */
  at: Date;
  changedAt: Date;
  lines: { uid: string; kind: "sale" | "return"; variationId: string | null; name: string; qty: number }[];
};

export type BookedLine = SquareOrder["lines"][number] & { target: Target | null };
export type BookedOrder = {
  orgId: string;
  orderId: string;
  version: number;
  state: string;
  facilityId: string;
  mode: SaleMode;
  soldOn: string;
  /** The day the Reconciler sees. The same as soldOn unless that month was already closed. */
  bookedOn: string;
  lines: BookedLine[];
  waiting: number;
  seenAt: Date;
};

/** The day a sale belongs to where the location is, as "2026-12-24". */
export function businessDate(at: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/**
 * The order as it goes on the books. Choices made when it was first seen stay: a changed match
 * or mode applies to later sales. Lines still without a match take the current one. A sale
 * that arrives after its month closed is dated today, as every late entry is.
 */
export function bookOrder(i: { orgId: string; order: SquareOrder; before: BookedOrder | null; location: SquareLocation & { facilityId: string }; mode: SaleMode; targets: Map<string, Target>; periods: Period[]; now: Date }): BookedOrder {
  const { order, before } = i;
  const facilityId = before?.facilityId ?? i.location.facilityId;
  const soldOn = before?.soldOn ?? businessDate(order.at, i.location.timezone);
  const lines = order.lines.map((l) => ({
    ...l,
    // A typed-in amount has no item behind it, so there is nothing to match.
    target: before?.lines.find((b) => b.uid === l.uid && b.kind === l.kind)?.target ?? (l.variationId ? (i.targets.get(l.variationId) ?? null) : ({ kind: "ignore" } as const)),
  }));
  return {
    orgId: i.orgId,
    orderId: order.id,
    version: order.version,
    state: order.state,
    facilityId,
    mode: before?.mode ?? i.mode,
    soldOn,
    bookedOn: before?.bookedOn ?? (isLocked(statusOf(i.periods, facilityId, soldOn.slice(0, 7))) ? businessDate(i.now, i.location.timezone) : soldOn),
    lines,
    waiting: order.state === "COMPLETED" ? lines.filter((l) => !l.target).length : 0,
    seenAt: i.now,
  };
}

/** The same order again, for lines that were waiting for a match. */
export function rebook(o: BookedOrder, targets: Map<string, Target>): BookedOrder {
  const lines = o.lines.map((l) => ({ ...l, target: l.target ?? (l.variationId ? (targets.get(l.variationId) ?? null) : null) }));
  return { ...o, lines, waiting: o.state === "COMPLETED" ? lines.filter((l) => !l.target).length : 0 };
}

/**
 * What an order takes from stock. Only a completed order counts; a voided one takes nothing.
 * A refunded bottle goes back. A refunded pour doesn't: it was poured.
 */
export function rowsOf(o: BookedOrder, skus: Sku[]): { shelf: ShelfMove[]; pos: PosSale[] } {
  const shelf: ShelfMove[] = [];
  const pos: PosSale[] = [];
  if (o.state !== "COMPLETED") return { shelf, pos };
  for (const l of o.lines) {
    const t = l.target;
    if (!t || t.kind === "ignore" || !(l.qty > 0)) continue;
    const sku = skus.find((s) => s.id === t.skuId);
    if (!sku) continue;
    const id = `sq:${o.orderId}:${l.kind}:${l.uid}`;
    const back = l.kind === "return";
    const base = { orgId: o.orgId, id, facilityId: o.facilityId, skuId: sku.id, happenedOn: o.bookedOn, orderId: o.orderId, note: l.name, recordedBy: "Square", createdAt: o.seenAt };
    if (t.kind === "bottle" && Number.isInteger(l.qty)) {
      const units = back ? l.qty : -l.qty;
      if (o.mode === "shelf") shelf.push({ ...base, kind: back ? "refund" : "sale", units, ml: 0 });
      else pos.push({ id, orgId: o.orgId, facilityId: o.facilityId, soldOn: o.bookedOn, skuId: sku.id, units: -units, channel: "tasting room", importedAt: o.seenAt });
    } else if (!back) {
      // Part of a bottle, sold by measure, is poured like a drink.
      const ml = Math.round(l.qty * (t.kind === "pour" ? t.ml : sku.sizeMl) * 10) / 10;
      shelf.push({ ...base, kind: o.mode === "shelf" ? "pour" : "bond_pour", units: 0, ml: -ml });
    }
  }
  return { shelf, pos };
}

/**
 * Selling straight from bond, a bottle leaves bond when it is opened behind the bar. This finds
 * each bottle the pours have opened, as a sale for the Reconciler. Bottle n always gets the
 * same id, so counting again adds only what is new.
 */
export function openedBottles(i: { orgId: string; facilityId: string; sku: Sku; pours: { on: string; ml: number }[]; now: Date }): { shelf: ShelfMove[]; pos: PosSale[] } {
  const shelf: ShelfMove[] = [];
  const pos: PosSale[] = [];
  let poured = 0;
  let opened = 0;
  for (const p of [...i.pours].sort((a, b) => a.on.localeCompare(b.on))) {
    poured += Math.abs(p.ml);
    while (poured > opened * i.sku.sizeMl + 0.05) {
      opened++;
      const id = `sqopen:${i.facilityId}:${i.sku.id}:${opened}`;
      shelf.push({ orgId: i.orgId, id, facilityId: i.facilityId, skuId: i.sku.id, kind: "opened", units: 1, ml: 0, happenedOn: p.on, orderId: null, note: "Opened for pours", recordedBy: "Square", createdAt: i.now });
      pos.push({ id, orgId: i.orgId, facilityId: i.facilityId, soldOn: p.on, skuId: i.sku.id, units: 1, channel: "opened for pours", importedAt: i.now });
    }
  }
  return { shelf, pos };
}

export type SquareEvent = { type: string; merchantId: string; orderId: string | null; revokedAt: Date | null };

/** The parts of a Square notice we act on. The order itself is always read from Square again. */
export function readEvent(body: string): SquareEvent | null {
  let e: { type?: unknown; merchant_id?: unknown; data?: { object?: Record<string, { order_id?: unknown; revoked_at?: unknown } | undefined> } };
  try {
    e = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof e?.type !== "string" || typeof e.merchant_id !== "string") return null;
  const o = e.data?.object ?? {};
  const orderId = (o.payment ?? o.refund ?? o.order_updated ?? o.order_created)?.order_id;
  const revoked = o.revocation?.revoked_at;
  return { type: e.type, merchantId: e.merchant_id, orderId: typeof orderId === "string" ? orderId : null, revokedAt: typeof revoked === "string" ? new Date(revoked) : null };
}

/** Notices can overlap and orders can show up a little late, so each pull reaches back a bit. */
export const PULL_OVERLAP_MS = 15 * 60_000;
/** Square holds offline sales for up to 72 hours. Once a day a pull reaches back past that. */
export const DEEP_PULL_MS = 73 * 3_600_000;
export const PULL_PAGES = 4;

/** Where the next pull starts, and whether it is the daily deep one. */
export function pullFrom(s: { startsOn: string; pulledTo: Date | null; deepPulledTo: Date | null }, now: Date): { since: Date; deep: boolean } {
  // A day early, because the start date is the location's day and Square answers in UTC. Older sales are dropped by date.
  const start = new Date(new Date(`${s.startsOn}T00:00:00.000Z`).getTime() - 86_400_000);
  if (!s.pulledTo) return { since: start, deep: true };
  const deep = !s.deepPulledTo || now.getTime() - s.deepPulledTo.getTime() > 86_400_000;
  const back = Math.min(s.pulledTo.getTime() - PULL_OVERLAP_MS, deep ? now.getTime() - DEEP_PULL_MS : Infinity);
  return { since: new Date(Math.max(start.getTime(), back)), deep };
}
