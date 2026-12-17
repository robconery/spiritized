import type { Draft, PosSale, SupplierBill } from "./model";

/** Every draft a company's agents wrote, newest first. */
export interface DraftReader {
  forOrg(orgId: string): Promise<Draft[]>;
}

/** The point-of-sale sales and supplier invoices of a company. */
export interface InputsReader {
  posSales(orgId: string): Promise<PosSale[]>;
  bills(orgId: string): Promise<SupplierBill[]>;
}
