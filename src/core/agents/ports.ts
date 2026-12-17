import type { Candidate, Draft, PosSale, SupplierBill } from "./model";

/** Stores agent drafts and the decisions people make on them. */
export interface DraftWriter {
  add(drafts: (Candidate & { id: string; orgId: string; createdAt: Date })[]): Promise<void>;
  decide(orgId: string, id: string, status: Exclude<Draft["status"], "pending">, by: string, at: Date, reason: string | null): Promise<void>;
  edit(orgId: string, id: string, params: Record<string, unknown>, by: string): Promise<void>;
}

/** Stores what agents read: point-of-sale sales and supplier invoices. */
export interface InputsWriter {
  addPosSales(rows: PosSale[]): Promise<void>;
  addBill(bill: SupplierBill): Promise<void>;
}
