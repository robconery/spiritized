/** The physical plant: facilities, vessels, barrels, batches and products. */
import { InvalidEntry } from "../ledger/model";

export type FacilityKind = "dsp" | "tasting_room" | "warehouse";
export type Facility = { id: string; orgId: string; name: string; kind: FacilityKind; registry: string | null; location: string | null };
export type VesselKind = "fermenter" | "still" | "receiver" | "feints" | "proofing";
export type Vessel = { id: string; orgId: string; facilityId: string; name: string; kind: VesselKind; capacityGal: number | null };
export type Barrel = { id: string; orgId: string; facilityId: string; number: string; cooperage: string | null; sizeGal: number; charLevel: string | null; rack: string | null };
export type Batch = { id: string; orgId: string; facilityId: string; code: string; spirit: string; recipe: string | null; vesselId: string | null; gallons: number; startedAt: Date; createdBy: string };
export type Sku = { id: string; orgId: string; code: string; name: string; sizeMl: number; proof: number; priceCents: number };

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
