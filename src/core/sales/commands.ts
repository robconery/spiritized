import { RecordEntry, type Actor } from "../floor/commands";
import { removalEvent } from "../floor/model";
import { InvalidEntry, reversalOf } from "../ledger/model";
import type { EventLog } from "../ledger/ports";
import type { LedgerReader } from "../ledger/queries";
import type { PlantReader } from "../plant/queries";
import { cleanName } from "../plant/model";
import type { Clock, IdGen } from "../shared/ports";
import { cleanEmail, must } from "../tenancy/model";
import { type CustomerKind, type InvoiceLine, InvoiceLocked, addDays, cleanLines } from "./model";
import type { CustomerWriter, InvoiceWriter } from "./ports";
import type { SalesReader } from "./queries";

type CustomerInput = { name: string; kind: CustomerKind; email: string | null; phone: string | null; address: string | null; terms: number };

function clean(c: CustomerInput) {
  if (!(c.terms >= 0 && c.terms <= 120)) throw new InvalidEntry("Payment terms are between 0 and 120 days.");
  return { name: cleanName(c.name, "customer"), kind: c.kind, email: c.email?.trim() ? cleanEmail(c.email) : null, phone: c.phone?.trim() || null, address: c.address?.trim() || null, terms: Math.round(c.terms) };
}

/** Adds a customer. */
export class AddCustomer {
  constructor(private readonly d: { customers: CustomerWriter; ids: IdGen; clock: Clock }) {}
  async execute(input: { who: Actor } & CustomerInput): Promise<string> {
    must(input.who.role, "invoice");
    const id = `c_${this.d.ids.next()}`;
    await this.d.customers.add({ id, orgId: input.who.orgId, ...clean(input), createdAt: this.d.clock.now() });
    return id;
  }
}

/** Changes a customer's details. */
export class ChangeCustomer {
  constructor(private readonly d: { customers: CustomerWriter; sales: SalesReader }) {}
  async execute(input: { who: Actor; id: string } & CustomerInput): Promise<void> {
    must(input.who.role, "invoice");
    const c = (await this.d.sales.customers(input.who.orgId)).find((x) => x.id === input.id);
    if (!c) throw new InvalidEntry("That customer wasn't found.");
    await this.d.customers.change({ ...c, ...clean(input) });
  }
}

/** Writes or rewrites a draft invoice with the next number. */
export class SaveInvoice {
  constructor(private readonly d: { invoices: InvoiceWriter; sales: SalesReader; plant: PlantReader; ids: IdGen; clock: Clock }) {}
  async execute(input: { who: Actor; id: string | null; facilityId: string; customerId: string; issuedOn: string; lines: InvoiceLine[]; notes: string | null; removeTaxpaid: boolean }): Promise<string> {
    must(input.who.role, "invoice");
    const [customers, invoices, plant] = await Promise.all([this.d.sales.customers(input.who.orgId), this.d.sales.invoices(input.who.orgId), this.d.plant.forOrg(input.who.orgId)]);
    const customer = customers.find((c) => c.id === input.customerId);
    if (!customer) throw new InvalidEntry("Pick a customer.");
    if (!plant.facilities.some((f) => f.id === input.facilityId)) throw new InvalidEntry("Pick the facility the bottles leave from.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.issuedOn)) throw new InvalidEntry("Pick the invoice date.");
    const lines = cleanLines(input.lines);
    for (const l of lines) if (l.skuId && !plant.skus.some((s) => s.id === l.skuId)) throw new InvalidEntry("One of the products no longer exists.");
    const base = { orgId: input.who.orgId, facilityId: input.facilityId, customerId: customer.id, issuedOn: input.issuedOn, dueOn: addDays(input.issuedOn, customer.terms), lines, notes: input.notes?.trim() || null, removeTaxpaid: input.removeTaxpaid };
    if (input.id) {
      const existing = invoices.find((i) => i.id === input.id);
      if (!existing) throw new InvalidEntry("That invoice wasn't found.");
      if (existing.status !== "draft") throw new InvoiceLocked("An issued invoice can't be changed. Void it and write a new one.");
      await this.d.invoices.replace({ ...existing, ...base });
      return existing.id;
    }
    const id = `i_${this.d.ids.next()}`;
    const number = invoices.reduce((m, i) => Math.max(m, i.number), 1000) + 1;
    await this.d.invoices.add({ id, number, status: "draft", createdBy: input.who.name, createdAt: this.d.clock.now(), paidOn: null, ...base });
    return id;
  }
}

/** Issues an invoice. When it carries bottles and the box is ticked, their taxpaid removal posts to the ledger. */
export class IssueInvoice {
  constructor(private readonly d: { invoices: InvoiceWriter; sales: SalesReader; plant: PlantReader; record: RecordEntry; ids: IdGen }) {}
  async execute(input: { who: Actor; id: string }): Promise<void> {
    must(input.who.role, "invoice");
    const [invoices, plant] = await Promise.all([this.d.sales.invoices(input.who.orgId), this.d.plant.forOrg(input.who.orgId)]);
    const inv = invoices.find((i) => i.id === input.id);
    if (!inv) throw new InvalidEntry("That invoice wasn't found.");
    if (inv.status !== "draft") throw new InvoiceLocked("That invoice is already issued.");
    if (inv.removeTaxpaid) {
      const at = new Date(`${inv.issuedOn}T18:00:00.000Z`);
      const events = inv.lines
        .flatMap((l) => {
          const sku = plant.skus.find((s) => s.id === l.skuId);
          if (!sku) return [];
          return removalEvent({ id: this.d.ids.next(), facilityId: inv.facilityId, at, sku, units: l.qty, channel: "invoice", note: `Invoice ${inv.number}`, data: { invoiceId: inv.id } });
        });
      await this.d.record.execute({ who: input.who, events });
    }
    await this.d.invoices.setStatus(input.who.orgId, inv.id, "issued", null);
  }
}

/** Marks an invoice paid on a date. */
export class MarkInvoicePaid {
  constructor(private readonly d: { invoices: InvoiceWriter; sales: SalesReader }) {}
  async execute(input: { who: Actor; id: string; paidOn: string }): Promise<void> {
    must(input.who.role, "invoice");
    const inv = (await this.d.sales.invoices(input.who.orgId)).find((i) => i.id === input.id);
    if (!inv) throw new InvalidEntry("That invoice wasn't found.");
    if (inv.status !== "issued") throw new InvoiceLocked("Only an issued invoice can be marked paid.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn)) throw new InvalidEntry("Pick the date it was paid.");
    await this.d.invoices.setStatus(input.who.orgId, inv.id, "paid", input.paidOn);
  }
}

/** Voids an invoice. Any taxpaid removal it posted is reversed. */
export class VoidInvoice {
  constructor(private readonly d: { invoices: InvoiceWriter; sales: SalesReader; ledger: LedgerReader; log: EventLog; ids: IdGen; clock: Clock }) {}
  async execute(input: { who: Actor; id: string }): Promise<void> {
    must(input.who.role, "invoice");
    const inv = (await this.d.sales.invoices(input.who.orgId)).find((i) => i.id === input.id);
    if (!inv) throw new InvalidEntry("That invoice wasn't found.");
    if (inv.status === "void") return;
    if (inv.status === "paid") throw new InvoiceLocked("A paid invoice can't be voided.");
    const events = await this.d.ledger.forOrg(input.who.orgId);
    const reversed = new Set(events.map((e) => e.reverses).filter(Boolean));
    const now = this.d.clock.now();
    const revs = events
      .filter((e) => e.data?.invoiceId === inv.id && e.type === "removed_taxpaid" && !reversed.has(e.id))
      .map((e) => ({ ...reversalOf(e, this.d.ids.next(), now), orgId: input.who.orgId, recordedAt: now, recordedBy: input.who.name, actor: "person" as const, draftId: null }));
    if (revs.length) await this.d.log.append(revs);
    await this.d.invoices.setStatus(input.who.orgId, inv.id, "void", null);
  }
}
