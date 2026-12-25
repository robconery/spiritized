/**
 * Work logged on the floor, turned into ledger events. Each builder checks what a
 * person typed and returns the events to append; the RecordEntry command posts them.
 */
import {
  type BarrelState,
  type HolderContents,
  InvalidEntry,
  type NewEvent,
  bottleProofGallons,
  bottleWineGallons,
  casesHolder,
  checkGauge,
  proofGallons,
  round2,
} from "../ledger/model";
import type { Sku } from "../plant/model";
import { MATERIALS, type MaterialId } from "../reports/model/forms";

type Ids = () => string;
const blank = (id: string, facilityId: string, at: Date): Omit<NewEvent, "type"> => ({
  id,
  facilityId,
  happenedAt: at,
  fromAccount: null,
  toAccount: null,
  fromHolder: null,
  toHolder: null,
  wineGallons: 0,
  proof: 0,
  proofGallons: 0,
  batchId: null,
  skuId: null,
  units: 0,
  note: null,
  data: null,
  reverses: null,
});

const num = (v: unknown, what: string) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, ""));
  if (!Number.isFinite(n)) throw new InvalidEntry(`${what} must be a number.`);
  return n;
};
export const optionalNum = (v: unknown) => (v === null || v === undefined || String(v).trim() === "" ? null : num(v, "That value"));

/** Pounds of each grain, gallons of molasses: 5110.40 Part VI. */
export type Materials = Partial<Record<MaterialId, number>>;

/** Reads the amounts typed for a mash. Blank means none; anything else must be a positive number. */
export function materialsOf(read: (id: MaterialId) => string): Materials {
  const out: Materials = {};
  for (const id of Object.keys(MATERIALS) as MaterialId[]) {
    const raw = read(id).replace(/,/g, "").trim();
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) throw new InvalidEntry(`${MATERIALS[id].label} must be a number of ${MATERIALS[id].unit === "lb" ? "pounds" : "gallons"}.`);
    if (n > 0) out[id] = n;
  }
  return out;
}

export function mashEvent(i: { id: string; facilityId: string; at: Date; batchId: string; vesselId: string; gallons: number; gravity: number | null; recipe: string | null; spirit?: string | null; materials?: Materials | null }): NewEvent {
  if (!(i.gallons > 0)) throw new InvalidEntry("How many gallons went into the fermenter?");
  return { ...blank(i.id, i.facilityId, i.at), type: "mashed", toHolder: null, batchId: i.batchId, data: { vesselId: i.vesselId, gallons: i.gallons, gravity: i.gravity, recipe: i.recipe, ...(i.spirit ? { spirit: i.spirit } : {}), ...(i.materials && Object.keys(i.materials).length ? { materials: i.materials } : {}) } };
}

export function readingEvent(i: { id: string; facilityId: string; at: Date; vesselId: string; batchId: string | null; gravity: number | null; tempF: number | null; abv: number | null; ph: number | null; note: string | null }): NewEvent {
  if (i.gravity === null && i.tempF === null && i.abv === null && i.ph === null && !i.note) throw new InvalidEntry("Enter at least one reading.");
  if (i.gravity !== null && (i.gravity < 0.95 || i.gravity > 1.2)) throw new InvalidEntry("Specific gravity is usually between 0.950 and 1.200.");
  return {
    ...blank(i.id, i.facilityId, i.at),
    type: "reading",
    batchId: i.batchId,
    note: i.note,
    data: { vesselId: i.vesselId, gravity: i.gravity, tempF: i.tempF, abv: i.abv, ph: i.ph },
  };
}

/**
 * Parses a spoken or typed reading such as "fermenter 3, gravity 1.010, 82 degrees".
 * Returns the vessel words and the values it found.
 */
export function parseReading(text: string): { vessel: string | null; gravity: number | null; tempF: number | null; abv: number | null; ph: number | null } {
  const t = text.toLowerCase();
  const pick = (re: RegExp) => {
    const m = re.exec(t);
    return m ? Number(m[1]) : null;
  };
  const vessel = /^([a-z]+[\s-]*\d+)/.exec(t.trim())?.[1]?.replace(/\s+/g, " ") ?? null;
  return {
    vessel,
    gravity: pick(/(?:gravity|sg)\s*(?:of\s*)?(\d\.\d{2,3})/) ?? pick(/\b(1\.\d{3}|0\.9\d{2})\b/),
    tempF: pick(/(\d{2,3}(?:\.\d)?)\s*(?:degrees|deg|°|f\b)/),
    abv: pick(/(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)\s*(?:abv)?/),
    ph: pick(/ph\s*(\d(?:\.\d+)?)/),
  };
}

export type Cut = { cut: "heads" | "hearts" | "tails"; wineGallons: number; proof: number; receiverId: string };

/** A still run: each cut is produced into the production account and its receiver. */
export function stillRunEvents(i: { ids: Ids; facilityId: string; at: Date; batchId: string | null; stillId: string | null; spirit: string; cuts: Cut[] }): NewEvent[] {
  const cuts = i.cuts.filter((c) => c.wineGallons > 0);
  if (!cuts.length) throw new InvalidEntry("Record at least one cut with its wine gallons and proof.");
  return cuts.map((c) => {
    checkGauge(c.wineGallons, c.proof);
    if (!c.receiverId) throw new InvalidEntry(`Pick where the ${c.cut} went.`);
    return {
      ...blank(i.ids(), i.facilityId, i.at),
      type: "distilled",
      fromAccount: "outside",
      toAccount: "production",
      toHolder: c.receiverId,
      wineGallons: c.wineGallons,
      proof: c.proof,
      proofGallons: proofGallons(c.wineGallons, c.proof),
      batchId: i.batchId,
      data: { cut: c.cut, stillId: i.stillId, spirit: i.spirit },
    };
  });
}

/** Fill barrels from a receiver: production to storage. Each barrel gets the same wine gallons. */
export function fillEvents(i: { ids: Ids; facilityId: string; at: Date; barrels: BarrelState[]; fromVesselId: string; wineGallonsEach: number; proof: number; spirit: string; cooperage?: "new" | "used" | null }): NewEvent[] {
  if (!i.barrels.length) throw new InvalidEntry("Pick at least one empty barrel.");
  checkGauge(i.wineGallonsEach, i.proof);
  for (const b of i.barrels) {
    if (b.status !== "empty") throw new InvalidEntry(`Barrel ${b.number} isn't empty.`);
    if (i.wineGallonsEach > b.sizeGal * 1.05) throw new InvalidEntry(`${i.wineGallonsEach} gallons won't fit in barrel ${b.number} (${b.sizeGal} gal).`);
  }
  if (!i.spirit.trim()) throw new InvalidEntry("What spirit is going into the barrels?");
  return i.barrels.map((b) => ({
    ...blank(i.ids(), i.facilityId, i.at),
    type: "barrel_filled",
    fromAccount: "production",
    toAccount: "storage",
    fromHolder: i.fromVesselId,
    toHolder: b.id,
    wineGallons: i.wineGallonsEach,
    proof: i.proof,
    proofGallons: proofGallons(i.wineGallonsEach, i.proof),
    data: { spirit: i.spirit.trim(), barrelNumber: b.number, ...(i.cooperage ? { cooperage: i.cooperage } : {}) },
  }));
}

/** A regauge reading. The Warehouse agent drafts the difference against book for approval. */
export function gaugeEvent(i: { id: string; facilityId: string; at: Date; barrel: BarrelState; wineGallons: number; proof: number }): NewEvent {
  if (i.barrel.status !== "aging") throw new InvalidEntry(`Barrel ${i.barrel.number} is empty.`);
  checkGauge(i.wineGallons, i.proof);
  return {
    ...blank(i.id, i.facilityId, i.at),
    type: "gauged",
    wineGallons: i.wineGallons,
    proof: i.proof,
    proofGallons: proofGallons(i.wineGallons, i.proof),
    data: { barrelId: i.barrel.id, barrelNumber: i.barrel.number, bookProofGallons: i.barrel.proofGallons, bookWineGallons: i.barrel.wineGallons },
  };
}

/** A gain or loss that brings a holder's book in line with a gauge. Positive diff = gain. */
export function adjustmentEvent(i: { id: string; facilityId: string; at: Date; account: "production" | "storage" | "processing"; holderId: string; wineGallons: number; proofGallons: number; note: string; data?: Record<string, unknown> }): NewEvent | null {
  const pg = round2(i.proofGallons);
  if (Math.abs(pg) < 0.01) return null;
  const gain = pg > 0;
  return {
    ...blank(i.id, i.facilityId, i.at),
    type: gain ? "gain" : "loss",
    fromAccount: gain ? "loss" : i.account,
    toAccount: gain ? i.account : "loss",
    fromHolder: gain ? null : i.holderId,
    toHolder: gain ? i.holderId : null,
    wineGallons: Math.abs(round2(i.wineGallons)),
    proof: 0,
    proofGallons: Math.abs(pg),
    note: i.note,
    data: i.data ?? null,
  };
}

/** Dump a barrel into a tank: storage to processing. A dump gauge that differs from book posts the difference first. */
export function dumpEvents(i: { ids: Ids; facilityId: string; at: Date; barrel: BarrelState; intoVesselId: string; gauge: { wineGallons: number; proof: number } | null }): NewEvent[] {
  if (i.barrel.status !== "aging") throw new InvalidEntry(`Barrel ${i.barrel.number} is already empty.`);
  if (!i.intoVesselId) throw new InvalidEntry("Pick the tank the barrel goes into.");
  const out: NewEvent[] = [];
  let wg = i.barrel.wineGallons;
  let pg = i.barrel.proofGallons;
  if (i.gauge) {
    checkGauge(i.gauge.wineGallons, i.gauge.proof);
    const gpg = proofGallons(i.gauge.wineGallons, i.gauge.proof);
    const adj = adjustmentEvent({
      id: i.ids(),
      facilityId: i.facilityId,
      at: i.at,
      account: "storage",
      holderId: i.barrel.id,
      wineGallons: i.gauge.wineGallons - wg,
      proofGallons: gpg - pg,
      note: `Dump gauge of barrel ${i.barrel.number}`,
    });
    if (adj) out.push(adj);
    wg = i.gauge.wineGallons;
    pg = gpg;
  }
  out.push({
    ...blank(i.ids(), i.facilityId, i.at),
    type: "barrel_dumped",
    fromAccount: "storage",
    toAccount: "processing",
    fromHolder: i.barrel.id,
    toHolder: i.intoVesselId,
    wineGallons: round2(wg),
    proof: wg > 0 ? Math.round((pg / wg) * 1000) / 10 : 0,
    proofGallons: round2(pg),
    data: { barrelNumber: i.barrel.number, spirit: i.barrel.spirit, ageDays: i.barrel.ageDays },
  });
  return out;
}

/** Spirit sent from production straight to processing (unaged spirits). */
export function toProcessingEvent(i: { id: string; facilityId: string; at: Date; fromVesselId: string; intoVesselId: string; wineGallons: number; proof: number }): NewEvent {
  checkGauge(i.wineGallons, i.proof);
  if (!i.fromVesselId || !i.intoVesselId) throw new InvalidEntry("Pick where it came from and where it went.");
  return {
    ...blank(i.id, i.facilityId, i.at),
    type: "to_processing",
    fromAccount: "production",
    toAccount: "processing",
    fromHolder: i.fromVesselId,
    toHolder: i.intoVesselId,
    wineGallons: i.wineGallons,
    proof: i.proof,
    proofGallons: proofGallons(i.wineGallons, i.proof),
  };
}

/** A bottling run: spirit leaves the tank as case goods, still in bond. Spirit left over in the tank can post as a loss. */
export function bottleEvents(i: { ids: Ids; facilityId: string; at: Date; fromVesselId: string; sku: Sku; units: number; tank: HolderContents | undefined; lossProofGallons: number | null }): NewEvent[] {
  if (!Number.isInteger(i.units) || i.units <= 0) throw new InvalidEntry("How many bottles were filled?");
  const pg = bottleProofGallons(i.sku.sizeMl, i.sku.proof, i.units);
  const wg = round2(bottleWineGallons(i.sku.sizeMl, i.units));
  const out: NewEvent[] = [
    {
      ...blank(i.ids(), i.facilityId, i.at),
      type: "bottled",
      fromAccount: "processing",
      toAccount: "processing",
      fromHolder: i.fromVesselId,
      toHolder: casesHolder(i.facilityId, i.sku.id),
      wineGallons: wg,
      proof: i.sku.proof,
      proofGallons: pg,
      skuId: i.sku.id,
      units: i.units,
      data: { sku: i.sku.code, tankProofGallons: i.tank?.proofGallons ?? null },
    },
  ];
  if (i.lossProofGallons && i.lossProofGallons > 0) {
    out.push({
      ...blank(i.ids(), i.facilityId, i.at),
      type: "loss",
      fromAccount: "processing",
      toAccount: "loss",
      fromHolder: i.fromVesselId,
      proofGallons: round2(i.lossProofGallons),
      note: "Bottling loss",
    });
  }
  return out;
}

/** Bottles leaving bond with tax paid: a sale, a distributor pickup or a move to the tasting room. */
export function removalEvent(i: { id: string; facilityId: string; at: Date; sku: Sku; units: number; channel: string; note: string | null; data?: Record<string, unknown> }): NewEvent {
  if (!Number.isInteger(i.units) || i.units <= 0) throw new InvalidEntry("How many bottles left?");
  return {
    ...blank(i.id, i.facilityId, i.at),
    type: "removed_taxpaid",
    fromAccount: "processing",
    toAccount: "taxpaid",
    fromHolder: casesHolder(i.facilityId, i.sku.id),
    wineGallons: round2(bottleWineGallons(i.sku.sizeMl, i.units)),
    proof: i.sku.proof,
    proofGallons: bottleProofGallons(i.sku.sizeMl, i.sku.proof, i.units),
    skuId: i.sku.id,
    units: i.units,
    note: i.note,
    data: { channel: i.channel, ...(i.data ?? {}) },
  };
}

/** A recorded loss from any holder (a spill, breakage, evaporation found at a gauge). */
export function lossEvent(i: { id: string; facilityId: string; at: Date; account: "production" | "storage" | "processing"; holderId: string | null; proofGallons: number; note: string }): NewEvent {
  if (!(i.proofGallons > 0)) throw new InvalidEntry("A loss needs proof gallons above zero.");
  if (!i.note.trim()) throw new InvalidEntry("Say what happened.");
  return { ...blank(i.id, i.facilityId, i.at), type: "loss", fromAccount: i.account, toAccount: "loss", fromHolder: i.holderId, proofGallons: round2(i.proofGallons), note: i.note.trim() };
}

/** The opening balance of a tank or barrel when a distillery starts on the ledger. */
export function openingEvent(i: { id: string; facilityId: string; at: Date; account: "production" | "storage" | "processing"; holderId: string; wineGallons: number; proof: number; data?: Record<string, unknown> }): NewEvent {
  checkGauge(i.wineGallons, i.proof);
  return {
    ...blank(i.id, i.facilityId, i.at),
    type: "opening",
    fromAccount: "outside",
    toAccount: i.account,
    toHolder: i.holderId,
    wineGallons: i.wineGallons,
    proof: i.proof,
    proofGallons: proofGallons(i.wineGallons, i.proof),
    data: i.data ?? null,
  };
}

/** A date a person picked on the floor; never in the future. */
export function happenedAt(input: string | null | undefined, now: Date): Date {
  if (!input) return now;
  const d = new Date(input.length <= 10 ? `${input}T12:00:00.000Z` : input);
  if (Number.isNaN(d.getTime())) throw new InvalidEntry("That date doesn't look right.");
  if (d.getTime() > now.getTime() + 60_000 * 5) throw new InvalidEntry("That date is in the future.");
  return d;
}

// ---------- what is in each vessel ----------
import type { Batch, Vessel } from "../plant/model";
import { type LedgerEvent, contentsProof, holderContents, reversedIds } from "../ledger/model";

export type Reading = { at: Date; gravity: number | null; tempF: number | null; abv: number | null; ph: number | null; note: string | null; by: string };
export type VesselStatus = Vessel & {
  wineGallons: number;
  proofGallons: number;
  proof: number;
  /** The batch fermenting in it, for a fermenter. */
  batch: (Batch & { days: number; readings: Reading[] }) | null;
  lastAt: Date | null;
};

/** Every vessel with what is in it now: spirit in gallons and proof, or the batch fermenting. */
export function vesselStatuses(vessels: Vessel[], batches: Batch[], events: LedgerEvent[], now: Date): VesselStatus[] {
  const contents = holderContents(events);
  const undone = reversedIds(events);
  const live = events.filter((e) => !undone.has(e.id) && e.type !== "reversal");
  const distilled = new Set(live.filter((e) => e.type === "distilled" && e.batchId).map((e) => e.batchId as string));
  const mashed = new Set(live.filter((e) => e.type === "mashed" && e.batchId).map((e) => e.batchId as string));
  return vessels.map((v) => {
    const c = contents.get(v.id);
    const active = batches
      .filter((b) => b.vesselId === v.id && mashed.has(b.id) && !distilled.has(b.id))
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
    const readings = active
      ? live
          .filter((e) => e.type === "reading" && (e.batchId === active.id || e.data?.vesselId === v.id) && e.happenedAt >= active.startedAt)
          .sort((a, b) => b.happenedAt.getTime() - a.happenedAt.getTime())
          .map((e) => ({ at: e.happenedAt, gravity: (e.data?.gravity as number) ?? null, tempF: (e.data?.tempF as number) ?? null, abv: (e.data?.abv as number) ?? null, ph: (e.data?.ph as number) ?? null, note: e.note, by: e.recordedBy }))
      : [];
    return {
      ...v,
      wineGallons: Math.max(0, c?.wineGallons ?? 0),
      proofGallons: c?.proofGallons ?? 0,
      proof: contentsProof(c),
      batch: active && v.kind === "fermenter" ? { ...active, days: Math.max(0, Math.floor((now.getTime() - active.startedAt.getTime()) / 86_400_000)), readings } : null,
      lastAt: c?.lastAt ?? null,
    };
  });
}

/** Ledger entries that touched a vessel or barrel, newest first. */
export function historyOf(holderId: string, events: LedgerEvent[]): LedgerEvent[] {
  return events
    .filter((e) => e.toHolder === holderId || e.fromHolder === holderId || e.data?.barrelId === holderId || e.data?.vesselId === holderId)
    .sort((a, b) => b.happenedAt.getTime() - a.happenedAt.getTime());
}
