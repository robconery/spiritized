/** The entries QuickBooks should hold, worked out from Proofline's records every time. */
import type { BillLine, Draft, SupplierBill } from "../../agents/model";
import { type Period, isLocked, statusOf } from "../../close/model";
import { type LedgerEvent, monthLabel, monthOf, monthStart, nextMonth, reversedIds } from "../../ledger/model";
import type { Facility } from "../../plant/model";
import { monthReports } from "../../reports/model";
import { type Customer, type Invoice, invoiceNumber, invoiceTotal, lineTotal } from "../../sales/model";
import { type Account, type Mapping, lineAccount } from "./accounts";

export type EntryKind = "invoice" | "bill" | "cogs" | "excise";
export type Party = { localId: string; name: string; email: string | null };

export type InvoiceDoc = { type: "invoice"; customer: Party; number: string; on: string; due: string; lines: { description: string; qty: number; unitCents: number; cents: number }[]; incomeAccountId: string; memo: string };
export type BillDoc = { type: "bill"; vendor: Party; number: string | null; on: string; payableAccountId: string; lines: { description: string; cents: number; accountId: string }[]; memo: string };
export type JournalDoc = { type: "journal"; number: string; on: string; lines: { side: "Debit" | "Credit"; accountId: string; cents: number; description: string }[]; memo: string };
export type Doc = InvoiceDoc | BillDoc | JournalDoc;

export type Entry = {
  kind: EntryKind;
  localId: string;
  title: string;
  who: string;
  on: string;
  cents: number;
  /** `void`: Proofline voided it. `gone`: undone here, and QuickBooks has no safe way to follow by itself. */
  want: "post" | "void" | "gone";
  /** Why it can't be sent yet. */
  waiting: string | null;
  doc: Doc | null;
};

export type EntryInputs = {
  startsOn: string;
  invoicePrefix: string;
  invoices: Invoice[];
  customers: Customer[];
  drafts: Draft[];
  bills: SupplierBill[];
  events: LedgerEvent[];
  periods: Period[];
  facilities: Facility[];
  mapping: Mapping;
  chart: Account[];
  /** The month's cost of goods by "facilityId:month", from the costing side. */
  costs: Map<string, { cogsCents: number; complete: boolean } | null>;
  now: Date;
};

/** QuickBooks takes 21 characters in a document number. */
const docNumber = (s: string) => s.slice(0, 21);
const lastDay = (month: string) => new Date(monthStart(nextMonth(month)).getTime() - 86_400_000).toISOString().slice(0, 10);

/** The finished months to send, by facility: every month from the start date that had work in it. */
export function monthsFor(i: Pick<EntryInputs, "events" | "startsOn" | "facilities" | "now">): { facilityId: string; month: string }[] {
  return i.facilities
    .filter((f) => f.kind === "dsp")
    .flatMap((f) => [...new Set(i.events.filter((e) => e.facilityId === f.id).map((e) => monthOf(e.happenedAt)))].filter((m) => lastDay(m) >= i.startsOn && m < monthOf(i.now)).map((month) => ({ facilityId: f.id, month })));
}

function invoiceEntry(inv: Invoice, i: EntryInputs): Entry {
  const c = i.customers.find((x) => x.id === inv.customerId);
  const number = invoiceNumber(i.invoicePrefix, inv.number);
  return {
    kind: "invoice",
    localId: inv.id,
    title: `Invoice ${number}`,
    who: c?.name ?? "A customer",
    on: inv.issuedOn,
    cents: invoiceTotal(inv),
    want: inv.status === "void" ? "void" : "post",
    waiting: c ? null : "The customer on this invoice wasn't found.",
    doc: c
      ? {
          type: "invoice",
          customer: { localId: c.id, name: c.name, email: c.email },
          number: docNumber(number),
          on: inv.issuedOn,
          due: inv.dueOn,
          lines: inv.lines.map((l) => ({ description: l.description, qty: l.qty, unitCents: l.unitCents, cents: lineTotal(l) })),
          incomeAccountId: i.mapping.sales,
          memo: `Proofline invoice ${number}`,
        }
      : null,
  };
}

function billEntry(d: Draft, i: EntryInputs): Entry | null {
  const b = i.bills.find((x) => x.id === d.params.billId);
  if (!b || b.billedOn < i.startsOn) return null;
  // The receipt a person approved, with any prices they changed.
  const lines = (d.params.lines as BillLine[] | undefined) ?? b.lines;
  const receipt = i.events.find((e) => e.draftId === d.id && e.type === "received");
  const undone = Boolean(receipt && reversedIds(i.events).has(receipt.id));
  const cents = lines.map((l) => Math.round(l.qty * l.unitCents));
  return {
    kind: "bill",
    localId: b.id,
    title: b.reference ? `Bill ${b.reference}` : "Bill",
    who: b.supplier,
    on: b.billedOn,
    cents: cents.reduce((s, c) => s + c, 0),
    want: undone ? "gone" : "post",
    waiting: null,
    doc: {
      type: "bill",
      vendor: { localId: b.supplier.trim().toLowerCase(), name: b.supplier, email: null },
      number: b.reference ? docNumber(b.reference) : null,
      on: b.billedOn,
      payableAccountId: i.mapping.payable,
      lines: lines.map((l, n) => ({ description: `${l.item}, ${l.qty} ${l.unit}`, cents: cents[n], accountId: lineAccount(l.account, i.mapping, i.chart) })),
      memo: `Proofline receipt${b.reference ? ` ${b.reference}` : ""}`,
    },
  };
}

function journal(number: string, month: string, cents: number, debit: string, credit: string, what: string): JournalDoc {
  return { type: "journal", number: docNumber(number), on: lastDay(month), memo: what, lines: [{ side: "Debit", accountId: debit, cents, description: what }, { side: "Credit", accountId: credit, cents, description: what }] };
}

function monthEntries(facilityId: string, month: string, i: EntryInputs): Entry[] {
  const place = i.facilities.find((f) => f.id === facilityId)?.name ?? "";
  const key = `${facilityId}:${month}`;
  const closed = isLocked(statusOf(i.periods, facilityId, month));
  const open = `Close ${monthLabel(month)} first. It goes across with the final numbers.`;
  // QuickBooks can refuse two journal entries with one number, so a second distillery gets its own.
  const nth = i.facilities.filter((f) => f.kind === "dsp").findIndex((f) => f.id === facilityId);
  const suffix = nth > 0 ? `-${nth + 1}` : "";
  const base = { localId: key, who: place, on: lastDay(month), want: "post" as const };
  const excise = Math.round(monthReports(i.events, facilityId, month).exciseDue * 100);
  const cost = i.costs.get(key) ?? null;
  const out: Entry[] = [];
  if (excise > 0) {
    const what = `Federal excise for ${monthLabel(month)}, ${place}`;
    out.push({ ...base, kind: "excise", title: `Excise, ${monthLabel(month)}`, cents: excise, waiting: closed ? null : open, doc: closed ? journal(`EXCISE ${month}${suffix}`, month, excise, i.mapping.exciseExpense, i.mapping.excisePayable, what) : null });
  }
  // A month with nothing sold has no cost of goods to send.
  if (cost?.complete && cost.cogsCents === 0) return out;
  const waiting = !closed ? open : !cost ? `Proofline hasn't worked out the cost of goods for ${monthLabel(month)} yet. Nothing for you to do.` : !cost.complete ? `Some costs for ${monthLabel(month)} are missing, so the total would be too low. Add the missing costs and it goes across.` : null;
  const what = `Cost of goods sold for ${monthLabel(month)}, ${place}`;
  out.push({ ...base, kind: "cogs", title: `Cost of goods, ${monthLabel(month)}`, cents: cost?.cogsCents ?? 0, waiting, doc: cost && !waiting ? journal(`COGS ${month}${suffix}`, month, cost.cogsCents, i.mapping.cogs, i.mapping.finished, what) : null });
  return out;
}

/** Every entry QuickBooks should hold from the start date on, newest first. */
export function wantedEntries(i: EntryInputs): Entry[] {
  const invoices = i.invoices.filter((inv) => inv.status !== "draft" && inv.issuedOn >= i.startsOn).map((inv) => invoiceEntry(inv, i));
  const bills = i.drafts.filter((d) => d.agent === "capture" && d.status === "approved").flatMap((d) => billEntry(d, i) ?? []);
  const months = monthsFor(i).flatMap((m) => monthEntries(m.facilityId, m.month, i));
  return [...invoices, ...bills, ...months].sort((a, b) => b.on.localeCompare(a.on) || a.title.localeCompare(b.title));
}

/** What we last sent, in short, to tell when Proofline's numbers have changed since. A new mapping alone doesn't rewrite old entries. */
export const fingerprint = (doc: Doc) => `${doc.on} ${doc.lines.reduce((s, l) => s + l.cents, 0)}`;
export const VOIDED = "void";
