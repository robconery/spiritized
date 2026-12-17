import type { Customer, Invoice } from "./model";

/** A company's customers and invoices, newest invoice first. */
export interface SalesReader {
  customers(orgId: string): Promise<Customer[]>;
  invoices(orgId: string): Promise<Invoice[]>;
}
