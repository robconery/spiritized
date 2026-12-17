import type { LedgerEvent } from "./model";

/** Appends to the ledger. An event whose id is already there is skipped (idempotent). */
export interface EventLog {
  append(events: LedgerEvent[]): Promise<void>;
}
