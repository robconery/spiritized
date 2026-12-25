import type { CostRate } from "./model";

/** The prices a company pays, every month's. */
export interface CostRateReader {
  forOrg(orgId: string): Promise<CostRate[]>;
}
