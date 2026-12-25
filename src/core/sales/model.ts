/** Customers and simple printable invoices. */
import { InvalidEntry } from "../ledger/model";

export type CustomerKind = "distributor" | "retailer" | "restaurant" | "consumer";
export const CUSTOMER_KINDS: Record<CustomerKind, string> = { distributor: "Distributor", retailer: "Retailer", restaurant: "Restaurant or bar", consumer: "Consumer" };
export type Customer = { id: string; orgId: string; name: string; kind: CustomerKind; email: string | null; phone: string | null; address: string | null; terms: number; /** The price list they buy from. */ priceListId: string | null; createdAt: Date };

export type InvoiceLine = { skuId: string | null; description: string; qty: number; unitCents: number };
export type InvoiceStatus = "draft" | "issued" | "paid" | "void";
export type Invoice = {
  id: string;
  orgId: string;
  facilityId: string;
  number: number;
  customerId: string;
  issuedOn: string;
  dueOn: string;
  status: InvoiceStatus;
  lines: InvoiceLine[];
  notes: string | null;
  removeTaxpaid: boolean;
  createdBy: string;
  createdAt: Date;
  paidOn: string | null;
};

export const lineTotal = (l: InvoiceLine) => Math.round(l.qty * l.unitCents);
export const invoiceTotal = (i: Pick<Invoice, "lines">) => i.lines.reduce((s, l) => s + lineTotal(l), 0);

export function invoiceNumber(prefix: string, n: number) {
  return `${prefix}-${String(n).padStart(4, "0")}`;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** An issued invoice past its due date and unpaid. */
export const isOverdue = (i: Invoice, today: string) => i.status === "issued" && i.dueOn < today;

export function cleanLines(lines: InvoiceLine[]): InvoiceLine[] {
  const out = lines
    .map((l) => ({ ...l, description: l.description.trim(), qty: Number(l.qty), unitCents: Math.round(Number(l.unitCents)) }))
    .filter((l) => l.description || l.qty);
  if (!out.length) throw new InvalidEntry("Add at least one line.");
  for (const l of out) {
    if (!l.description) throw new InvalidEntry("Every line needs a description.");
    if (!(l.qty > 0)) throw new InvalidEntry(`The quantity for ${l.description} must be more than zero.`);
    if (l.skuId && !Number.isInteger(l.qty)) throw new InvalidEntry(`Bottles of ${l.description} are counted in whole numbers.`);
    if (!(l.unitCents >= 0)) throw new InvalidEntry(`The price for ${l.description} can't be negative.`);
  }
  return out;
}

export class InvoiceLocked extends Error {}
