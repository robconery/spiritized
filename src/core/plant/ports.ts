import type { Barrel, Batch, Facility, Sku, Vessel } from "./model";

/** Adds facilities and vessels. */
export interface PlantWriter {
  addFacility(f: Facility): Promise<void>;
  addVessels(v: Vessel[]): Promise<void>;
  addBarrels(b: Barrel[]): Promise<void>;
}

/** Adds products and moves barrels. */
export interface CatalogWriter {
  addSku(s: Sku): Promise<void>;
  moveBarrel(orgId: string, barrelId: string, rack: string): Promise<void>;
}

/** Records started batches. A batch whose id is already there is skipped (idempotent). */
export interface BatchLog {
  start(batches: Batch[]): Promise<void>;
}
