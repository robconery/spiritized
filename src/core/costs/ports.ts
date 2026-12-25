import type { CostRate } from "./model";

/** Keeps the prices a company pays. A price for the same thing and month is replaced. */
export interface CostRateWriter {
  set(orgId: string, rates: CostRate[]): Promise<void>;
}
