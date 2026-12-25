/** The physical plant: facilities, vessels, barrels, batches and products. */
import { type Materials, mashEvent } from "../floor/model";
import { InvalidEntry, type NewEvent } from "../ledger/model";

export type FacilityKind = "dsp" | "tasting_room" | "warehouse";
export type Facility = { id: string; orgId: string; name: string; kind: FacilityKind; registry: string | null; location: string | null };
export type VesselKind = "fermenter" | "still" | "receiver" | "feints" | "proofing";
export type Vessel = { id: string; orgId: string; facilityId: string; name: string; kind: VesselKind; capacityGal: number | null };
export type Barrel = { id: string; orgId: string; facilityId: string; number: string; cooperage: string | null; sizeGal: number; charLevel: string | null; rack: string | null };
export type Batch = { id: string; orgId: string; facilityId: string; code: string; spirit: string; recipe: string | null; vesselId: string | null; gallons: number; startedAt: Date; createdBy: string };
export type Sku = { id: string; orgId: string; code: string; name: string; sizeMl: number; proof: number; priceCents: number; /** Bottles in a case. */ casePack: number };

export const FACILITY_KINDS: Record<FacilityKind, string> = { dsp: "Distillery (DSP)", tasting_room: "Tasting room", warehouse: "Bonded warehouse" };
export const VESSEL_KINDS: Record<VesselKind, string> = {
  fermenter: "Fermenter",
  still: "Still",
  receiver: "Receiver",
  feints: "Feints tank",
  proofing: "Proofing tank",
};

/** Holder ids tell vessels and barrels apart at a glance. */
export const isBarrelId = (id: string) => id.startsWith("b_");

export function cleanName(name: string, what: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  if (!n) throw new InvalidEntry(`Give the ${what} a name.`);
  if (n.length > 80) throw new InvalidEntry(`Keep the ${what} name under 80 characters.`);
  return n;
}

/** "SD-0301", "SD-0302", ... from a prefix, a start and a count. */
export function barrelNumbers(prefix: string, start: number, count: number): string[] {
  if (count < 1 || count > 200) throw new InvalidEntry("Add between 1 and 200 barrels at a time.");
  const p = prefix.trim().toUpperCase() || "B";
  return Array.from({ length: count }, (_, i) => `${p}-${String(start + i).padStart(4, "0")}`);
}

export function money(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** The next free batch code of a year: "26-014". */
export function nextBatchCode(batches: Batch[], at: Date): string {
  const year = at.getUTCFullYear() % 100;
  const taken = new Set(batches.map((b) => b.code));
  let seq = batches.filter((b) => b.code.startsWith(`${year}-`)).length + 1;
  const code = () => `${year}-${String(seq).padStart(3, "0")}`;
  while (taken.has(code())) seq++;
  return code();
}

/** A mash started in a fermenter: the batch and its first ledger event. */
export function newMash(i: {
  id: string;
  eventId: string;
  plant: { vessels: Vessel[]; batches: Batch[] };
  facilityId: string;
  vesselId: string;
  spirit: string;
  recipe: string | null;
  gallons: number;
  gravity: number | null;
  at: Date;
  by: string;
  materials?: Materials;
}): { batch: Batch; event: NewEvent } {
  const vessel = i.plant.vessels.find((v) => v.id === i.vesselId && v.facilityId === i.facilityId);
  if (!vessel) throw new InvalidEntry("Pick a fermenter at this facility.");
  if (!i.spirit.trim()) throw new InvalidEntry("What are you making?");
  const event = mashEvent({ id: i.eventId, facilityId: i.facilityId, at: i.at, batchId: i.id, vesselId: vessel.id, gallons: i.gallons, gravity: i.gravity, recipe: i.recipe, spirit: i.spirit.trim(), materials: i.materials });
  const batch: Batch = { id: i.id, orgId: vessel.orgId, facilityId: i.facilityId, code: nextBatchCode(i.plant.batches, i.at), spirit: i.spirit.trim(), recipe: i.recipe?.trim() || null, vesselId: vessel.id, gallons: i.gallons, startedAt: i.at, createdBy: i.by };
  return { batch, event };
}
