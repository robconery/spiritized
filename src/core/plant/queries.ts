import type { Barrel, Batch, Facility, Sku, Vessel } from "./model";

export type Plant = { facilities: Facility[]; vessels: Vessel[]; barrels: Barrel[]; batches: Batch[]; skus: Sku[] };

/** Everything physical one company has. Small enough to load whole for a craft distillery. */
export interface PlantReader {
  forOrg(orgId: string): Promise<Plant>;
}
