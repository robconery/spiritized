import type { CostRate, Sale } from "./model";

/** The prices a company pays, every month's. */
export interface CostRateReader {
  forOrg(orgId: string): Promise<CostRate[]>;
}

/** Bottles sold at the tasting room's till, at the price Square lists for them. Refunds count below zero. */
export interface TillSales {
  forOrg(orgId: string): Promise<Sale[]>;
}
