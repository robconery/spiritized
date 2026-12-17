import type { Barrel, Batch, Facility, Sku, Vessel } from "./model";

/** Adds facilities and vessels. */
export interface PlantWriter {
  addFacility(f: Facility): Promise<void>;
  addVessels(v: Vessel[]): Promise<void>;
  addBarrels(b: Barrel[]): Promise<void>;
}

/** Adds batches and products. */
export interface CatalogWriter {
  addBatch(b: Batch): Promise<void>;
  addSku(s: Sku): Promise<void>;
  moveBarrel(orgId: string, barrelId: string, rack: string): Promise<void>;
}
