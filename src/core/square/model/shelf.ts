/**
 * Tasting-room stock: bottles whose tax is paid, waiting to be sold or poured. Bottles come in
 * with a taxpaid move on the ledger, so undoing the move takes them back out. Sales, pours,
 * refunds and counts are rows of their own that no TTB report reads.
 */
import { InvalidEntry, type LedgerEvent, reversedIds } from "../../ledger/model";
import type { Facility, Sku } from "../../plant/model";
import type { SaleMode } from "./mapping";

export type ShelfMove = {
  orgId: string;
  id: string;
  facilityId: string;
  skuId: string;
  kind: "sale" | "refund" | "pour" | "bond_pour" | "opened" | "count";
  units: number;
  ml: number;
  happenedOn: string;
  orderId: string | null;
  note: string | null;
  recordedBy: string;
  createdAt: Date;
};
export type ShelfTotal = { facilityId: string; skuId: string; units: number; ml: number };

/** `bottles` are sealed; `openMl` is what is left in the open one. `shortMl` is spirit sold that never came in. */
export type ShelfLine = { facilityId: string; sku: Sku; movedIn: number; bottles: number; openMl: number; shortMl: number };

export const TASTING_ROOM = "tasting room";

/** Marks a taxpaid removal as bottles arriving at a tasting room. Nothing for other channels. */
export function shelfData(facilities: Facility[], fromFacilityId: string, channel: string, roomId?: string | null): Record<string, unknown> | undefined {
  if (channel !== TASTING_ROOM) return undefined;
  const rooms = facilities.filter((f) => f.kind === "tasting_room");
  return { shelf: roomId ?? (rooms.length === 1 ? rooms[0].id : fromFacilityId) };
}

/** Bottles moved in from bond by facility and product, leaving out moves that were undone. */
export function movedIn(events: LedgerEvent[]): Map<string, number> {
  const undone = reversedIds(events);
  const m = new Map<string, number>();
  for (const e of events) {
    if (e.type !== "removed_taxpaid" || !e.skuId || typeof e.data?.shelf !== "string" || undone.has(e.id)) continue;
    const k = `${e.data.shelf}:${e.skuId}`;
    m.set(k, (m.get(k) ?? 0) + e.units);
  }
  return m;
}

/** What should be on the shelf for one product, from everything that came in and went out. */
export function shelfLine(facilityId: string, sku: Sku, inUnits: number, out: { units: number; ml: number }): ShelfLine {
  const total = Math.round(((inUnits + out.units) * sku.sizeMl + out.ml) * 10) / 10;
  if (total < 0) return { facilityId, sku, movedIn: inUnits, bottles: 0, openMl: 0, shortMl: -total };
  const bottles = Math.floor(total / sku.sizeMl + 1e-9);
  return { facilityId, sku, movedIn: inUnits, bottles, openMl: Math.max(0, Math.round((total - bottles * sku.sizeMl) * 10) / 10), shortMl: 0 };
}

/** Every product that has ever been on a tasting-room shelf. */
export function shelf(events: LedgerEvent[], totals: ShelfTotal[], skus: Sku[]): ShelfLine[] {
  const ins = movedIn(events);
  const outs = new Map(totals.map((t) => [`${t.facilityId}:${t.skuId}`, t]));
  return [...new Set([...ins.keys(), ...outs.keys()])].flatMap((k) => {
    const [facilityId, skuId] = [k.slice(0, k.lastIndexOf(":")), k.slice(k.lastIndexOf(":") + 1)];
    const sku = skus.find((s) => s.id === skuId);
    return sku ? [shelfLine(facilityId, sku, ins.get(k) ?? 0, outs.get(k) ?? { units: 0, ml: 0 })] : [];
  });
}

/** The row that brings the book count to what someone counted, or null when they already agree. */
export function countDifference(line: ShelfLine, counted: { bottles: number; openMl: number }): { units: number; ml: number } | null {
  if (!Number.isInteger(counted.bottles) || counted.bottles < 0) throw new InvalidEntry("How many sealed bottles did you count?");
  if (!(counted.openMl >= 0) || counted.openMl > line.sku.sizeMl) throw new InvalidEntry(`The open bottle holds between 0 and ${line.sku.sizeMl} mL.`);
  const units = counted.bottles - line.bottles;
  const ml = Math.round((counted.openMl - line.openMl + line.shortMl) * 10) / 10;
  return units === 0 && ml === 0 ? null : { units, ml };
}

/**
 * How this company most likely sells: from a tasting-room shelf when it has a tasting room or
 * has moved bottles to one, otherwise straight from bond.
 */
export function suggestMode(facilities: Facility[], events: LedgerEvent[]): SaleMode {
  const moves = events.some((e) => e.type === "removed_taxpaid" && e.data?.channel === TASTING_ROOM && !e.draftId);
  return moves || facilities.some((f) => f.kind === "tasting_room") ? "shelf" : "bond";
}
