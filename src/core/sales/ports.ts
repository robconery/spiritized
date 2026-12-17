import type { Customer, Invoice, InvoiceStatus } from "./model";

/** Adds and changes customers. */
export interface CustomerWriter {
  add(c: Customer): Promise<void>;
  change(c: Customer): Promise<void>;
}

/** Adds invoices and moves them through issued, paid and void. */
export interface InvoiceWriter {
  add(i: Invoice): Promise<void>;
  replace(i: Invoice): Promise<void>;
  setStatus(orgId: string, id: string, status: InvoiceStatus, paidOn: string | null): Promise<void>;
}
