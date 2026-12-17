import type { LedgerEvent } from "./model";

/** The whole ledger of one company, oldest first. */
export interface LedgerReader {
  forOrg(orgId: string): Promise<LedgerEvent[]>;
}
