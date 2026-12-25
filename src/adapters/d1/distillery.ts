import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { Candidate, Draft, PosSale, SupplierBill } from "../../core/agents/model";
import type { DraftWriter, InputsWriter } from "../../core/agents/ports";
import type { DraftReader, InputsReader } from "../../core/agents/queries";
import type { Period } from "../../core/close/model";
import type { PeriodWriter } from "../../core/close/ports";
import type { PeriodReader } from "../../core/close/queries";
import type { LedgerEvent } from "../../core/ledger/model";
import type { EventLog } from "../../core/ledger/ports";
import type { LedgerReader } from "../../core/ledger/queries";
import type { Barrel, Batch, Facility, Sku, Vessel } from "../../core/plant/model";
import type { BatchLog, CatalogWriter, PlantWriter } from "../../core/plant/ports";
import type { PlantReader } from "../../core/plant/queries";
import type { SampleCompany } from "../../core/sample/model";
import type { SampleWriter } from "../../core/sample/ports";
import type { Customer, Invoice, InvoiceStatus } from "../../core/sales/model";
import type { CustomerWriter, InvoiceWriter } from "../../core/sales/ports";
import type { SalesReader } from "../../core/sales/queries";
import type { Invite, Membership, Org } from "../../core/tenancy/model";
import type { CompanyWriter, NewCompany, TeamWriter } from "../../core/tenancy/ports";
import type { MyCompanies, OrgProfile, TeamList } from "../../core/tenancy/queries";
import * as t from "../../db/schema";

type Db = DrizzleD1Database;

// D1 limits bound parameters per statement; insert big lists in chunks.
const chunks = <T>(rows: T[], size: number) => Array.from({ length: Math.ceil(rows.length / size) }, (_, n) => rows.slice(n * size, n * size + size));
const ROWS_PER_INSERT = 4;

// ---------------- reads ----------------

/** Query: the companies someone belongs to. */
export class D1MyCompanies implements MyCompanies {
  constructor(private readonly db: Db) {}
  async forUser(userId: string) {
    const rows = await this.db.select({ org: t.org, role: t.membership.role }).from(t.membership).innerJoin(t.org, eq(t.org.id, t.membership.orgId)).where(eq(t.membership.userId, userId)).orderBy(asc(t.org.createdAt));
    return rows.map((r) => ({ org: r.org as Org, role: r.role }));
  }
}

/** Query: one company's details. */
export class D1OrgProfile implements OrgProfile {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string) {
    const [row] = await this.db.select().from(t.org).where(eq(t.org.id, orgId)).limit(1);
    return (row as Org | undefined) ?? null;
  }
}

/** Query: a company's people and invitations. */
export class D1TeamList implements TeamList {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string) {
    const members = await this.db
      .select({ userId: t.user.id, name: t.user.name, email: t.user.email, role: t.membership.role, since: t.membership.createdAt })
      .from(t.membership)
      .innerJoin(t.user, eq(t.user.id, t.membership.userId))
      .where(eq(t.membership.orgId, orgId));
    const invites = await this.db.select().from(t.invite).where(and(eq(t.invite.orgId, orgId), isNull(t.invite.acceptedAt)));
    return { members, invites: invites as Invite[] };
  }
  async waitingFor(email: string) {
    return (await this.db.select().from(t.invite).where(and(eq(t.invite.email, email), isNull(t.invite.acceptedAt)))) as Invite[];
  }
}

/** Query: everything physical a company has. */
export class D1PlantReader implements PlantReader {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string) {
    const [facilities, vessels, barrels, batches, skus] = await Promise.all([
      this.db.select().from(t.facility).where(eq(t.facility.orgId, orgId)).orderBy(asc(t.facility.createdAt)),
      this.db.select().from(t.vessel).where(eq(t.vessel.orgId, orgId)).orderBy(asc(t.vessel.createdAt), asc(t.vessel.name)),
      this.db.select().from(t.barrel).where(eq(t.barrel.orgId, orgId)).orderBy(asc(t.barrel.number)),
      this.db.select().from(t.batch).where(eq(t.batch.orgId, orgId)).orderBy(desc(t.batch.startedAt)),
      this.db.select().from(t.sku).where(eq(t.sku.orgId, orgId)).orderBy(asc(t.sku.code)),
    ]);
    return {
      facilities: facilities.map((f) => withoutCreated(f) as Facility),
      vessels: vessels.map((v) => withoutCreated(v) as Vessel),
      barrels: barrels.map((b) => withoutCreated(b) as Barrel),
      batches: batches as Batch[],
      skus: skus.map((s) => withoutCreated(s) as Sku),
    };
  }
}

/** Query: the whole ledger of a company, oldest first. */
export class D1LedgerReader implements LedgerReader {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string) {
    const rows = await this.db.select().from(t.ledgerEvent).where(eq(t.ledgerEvent.orgId, orgId)).orderBy(asc(t.ledgerEvent.happenedAt), asc(t.ledgerEvent.recordedAt));
    return rows as LedgerEvent[];
  }
}

/** Query: agent drafts, newest first. */
export class D1DraftReader implements DraftReader {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string) {
    return (await this.db.select().from(t.draft).where(eq(t.draft.orgId, orgId)).orderBy(desc(t.draft.createdAt))) as Draft[];
  }
}

/** Query: point-of-sale sales and supplier invoices. */
export class D1InputsReader implements InputsReader {
  constructor(private readonly db: Db) {}
  async posSales(orgId: string) {
    return (await this.db.select().from(t.posSale).where(eq(t.posSale.orgId, orgId)).orderBy(asc(t.posSale.soldOn))) as PosSale[];
  }
  async bills(orgId: string) {
    return (await this.db.select().from(t.supplierBill).where(eq(t.supplierBill.orgId, orgId)).orderBy(desc(t.supplierBill.billedOn))) as SupplierBill[];
  }
}

/** Query: months marked ready, closed or filed. */
export class D1PeriodReader implements PeriodReader {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string) {
    return (await this.db.select().from(t.period).where(eq(t.period.orgId, orgId)).orderBy(desc(t.period.month))) as Period[];
  }
}

/** Query: customers and invoices. */
export class D1SalesReader implements SalesReader {
  constructor(private readonly db: Db) {}
  async customers(orgId: string) {
    return (await this.db.select().from(t.customer).where(eq(t.customer.orgId, orgId)).orderBy(asc(t.customer.name))) as Customer[];
  }
  async invoices(orgId: string) {
    return (await this.db.select().from(t.invoice).where(eq(t.invoice.orgId, orgId)).orderBy(desc(t.invoice.number))) as Invoice[];
  }
}

// ---------------- writes ----------------

/** Writes: companies. */
export class D1CompanyWriter implements CompanyWriter {
  constructor(private readonly db: Db) {}
  async create(c: NewCompany) {
    const now = c.org.createdAt;
    await this.db.batch([
      this.db.insert(t.org).values(c.org),
      this.db.insert(t.facility).values({ ...c.facility, createdAt: now }),
      this.db.insert(t.membership).values(c.owner),
      ...chunks(c.vessels.map((v, n) => ({ ...v, createdAt: new Date(now.getTime() + n) })), 10).map((rows) => this.db.insert(t.vessel).values(rows)),
    ]);
  }
  async rename(orgId: string, name: string, address: string | null) {
    await this.db.update(t.org).set({ name, address }).where(eq(t.org.id, orgId));
  }
}

/** Writes: invitations and memberships. */
export class D1TeamWriter implements TeamWriter {
  constructor(private readonly db: Db) {}
  async invite(i: Invite) {
    await this.db.insert(t.invite).values(i);
  }
  async accept(inviteId: string, m: Membership, at: Date) {
    await this.db.batch([this.db.insert(t.membership).values(m).onConflictDoNothing(), this.db.update(t.invite).set({ acceptedAt: at }).where(eq(t.invite.id, inviteId))]);
  }
  async remove(orgId: string, userId: string) {
    await this.db.delete(t.membership).where(and(eq(t.membership.orgId, orgId), eq(t.membership.userId, userId)));
  }
}

/** Writes: facilities, vessels and barrels. */
export class D1PlantWriter implements PlantWriter {
  constructor(private readonly db: Db) {}
  async addFacility(f: Facility) {
    await this.db.insert(t.facility).values({ ...f, createdAt: new Date() });
  }
  async addVessels(v: Vessel[]) {
    if (v.length) await this.db.insert(t.vessel).values(v.map((x) => ({ ...x, createdAt: new Date() })));
  }
  async addBarrels(b: Barrel[]) {
    const now = new Date();
    if (b.length) await this.db.batch(chunks(b, 8).map((rows) => this.db.insert(t.barrel).values(rows.map((x) => ({ ...x, createdAt: now }))).onConflictDoNothing()) as [never, ...never[]]);
  }
}

/** Writes: started batches. An id already stored is skipped, so a retry never doubles a batch. */
export class D1BatchLog implements BatchLog {
  constructor(private readonly db: Db) {}
  async start(batches: Batch[]) {
    if (batches.length) await this.db.batch(chunks(batches, 8).map((rows) => this.db.insert(t.batch).values(rows).onConflictDoNothing()) as [never, ...never[]]);
  }
}

/** Writes: products and barrel moves. */
export class D1CatalogWriter implements CatalogWriter {
  constructor(private readonly db: Db) {}
  async addSku(s: Sku) {
    await this.db.insert(t.sku).values({ ...s, createdAt: new Date() });
  }
  async reprice(s: Pick<Sku, "id" | "orgId" | "priceCents" | "casePack">) {
    await this.db.update(t.sku).set({ priceCents: s.priceCents, casePack: s.casePack }).where(and(eq(t.sku.orgId, s.orgId), eq(t.sku.id, s.id)));
  }
  async moveBarrel(orgId: string, barrelId: string, rack: string) {
    await this.db.update(t.barrel).set({ rack }).where(and(eq(t.barrel.orgId, orgId), eq(t.barrel.id, barrelId)));
  }
}

/** Writes: the ledger. Appends only; an id already stored is skipped, so a retry never doubles an entry. */
export class D1EventLog implements EventLog {
  constructor(private readonly db: Db) {}
  async append(events: LedgerEvent[]) {
    if (!events.length) return;
    await this.db.batch(chunks(events, ROWS_PER_INSERT).map((rows) => this.db.insert(t.ledgerEvent).values(rows).onConflictDoNothing()) as [never, ...never[]]);
  }
}

/** Writes: agent drafts and decisions. */
export class D1DraftWriter implements DraftWriter {
  constructor(private readonly db: Db) {}
  async add(drafts: (Candidate & { id: string; orgId: string; createdAt: Date })[]) {
    if (!drafts.length) return;
    await this.db.batch(chunks(drafts, 6).map((rows) => this.db.insert(t.draft).values(rows.map((d) => ({ ...d, status: "pending" as const })))) as [never, ...never[]]);
  }
  async decide(orgId: string, id: string, status: Exclude<Draft["status"], "pending">, by: string, at: Date, reason: string | null) {
    await this.db.update(t.draft).set({ status, decidedBy: by, decidedAt: at, reason }).where(and(eq(t.draft.orgId, orgId), eq(t.draft.id, id)));
  }
  async edit(orgId: string, id: string, params: Record<string, unknown>, by: string) {
    await this.db.update(t.draft).set({ params, editedBy: by }).where(and(eq(t.draft.orgId, orgId), eq(t.draft.id, id), eq(t.draft.status, "pending")));
  }
}

/** Writes: point-of-sale sales and supplier invoices. */
export class D1InputsWriter implements InputsWriter {
  constructor(private readonly db: Db) {}
  async addPosSales(rows: PosSale[]) {
    if (rows.length) await this.db.batch(chunks(rows, 10).map((r) => this.db.insert(t.posSale).values(r)) as [never, ...never[]]);
  }
  async addBill(bill: SupplierBill) {
    await this.db.insert(t.supplierBill).values(bill);
  }
}

/** Writes: months moving through ready, closed and filed. */
export class D1PeriodWriter implements PeriodWriter {
  constructor(private readonly db: Db) {}
  async markReady(p: Period) {
    await this.db.insert(t.period).values(p).onConflictDoNothing();
  }
  async close(orgId: string, facilityId: string, month: string, by: string, at: Date, packet: unknown) {
    const where = and(eq(t.period.orgId, orgId), eq(t.period.facilityId, facilityId), eq(t.period.month, month));
    await this.db.batch([
      this.db
        .insert(t.period)
        .values({ id: `p_${crypto.randomUUID()}`, orgId, facilityId, month, status: "closed", closedAt: at, closedBy: by, packet })
        .onConflictDoNothing(),
      this.db.update(t.period).set({ status: "closed", closedAt: at, closedBy: by, packet }).where(where),
    ]);
  }
  async markFiled(orgId: string, facilityId: string, month: string, confirmation: string, at: Date) {
    await this.db.update(t.period).set({ status: "filed", confirmation, filedAt: at }).where(and(eq(t.period.orgId, orgId), eq(t.period.facilityId, facilityId), eq(t.period.month, month)));
  }
}

/** Writes: customers. */
export class D1CustomerWriter implements CustomerWriter {
  constructor(private readonly db: Db) {}
  async add(c: Customer) {
    await this.db.insert(t.customer).values(c);
  }
  async change(c: Customer) {
    await this.db.update(t.customer).set({ name: c.name, kind: c.kind, email: c.email, phone: c.phone, address: c.address, terms: c.terms }).where(and(eq(t.customer.orgId, c.orgId), eq(t.customer.id, c.id)));
  }
}

/** Writes: invoices. */
export class D1InvoiceWriter implements InvoiceWriter {
  constructor(private readonly db: Db) {}
  async add(i: Invoice) {
    await this.db.insert(t.invoice).values(i);
  }
  async replace(i: Invoice) {
    await this.db
      .update(t.invoice)
      .set({ facilityId: i.facilityId, customerId: i.customerId, issuedOn: i.issuedOn, dueOn: i.dueOn, lines: i.lines, notes: i.notes, removeTaxpaid: i.removeTaxpaid })
      .where(and(eq(t.invoice.orgId, i.orgId), eq(t.invoice.id, i.id), eq(t.invoice.status, "draft")));
  }
  async setStatus(orgId: string, id: string, status: InvoiceStatus, paidOn: string | null) {
    await this.db.update(t.invoice).set({ status, paidOn }).where(and(eq(t.invoice.orgId, orgId), eq(t.invoice.id, id)));
  }
}

/** Writes: a whole sample company in one batch. */
export class D1SampleWriter implements SampleWriter {
  constructor(private readonly db: Db) {}
  async seed(c: SampleCompany) {
    const now = c.org.createdAt;
    const stmts = [
      this.db.insert(t.org).values(c.org),
      this.db.insert(t.facility).values(c.facilities.map((f, n) => ({ ...f, createdAt: new Date(now.getTime() + n) }))),
      this.db.insert(t.membership).values(c.owner),
      ...chunks(c.vessels.map((v, n) => ({ ...v, createdAt: new Date(now.getTime() + n) })), 10).map((r) => this.db.insert(t.vessel).values(r)),
      ...chunks(c.barrels.map((b) => ({ ...b, createdAt: now })), 8).map((r) => this.db.insert(t.barrel).values(r)),
      ...chunks(c.batches, 8).map((r) => this.db.insert(t.batch).values(r)),
      this.db.insert(t.sku).values(c.skus.map((s) => ({ ...s, createdAt: now }))),
      ...chunks(c.events, ROWS_PER_INSERT).map((r) => this.db.insert(t.ledgerEvent).values(r)),
      ...chunks(c.pos, 10).map((r) => this.db.insert(t.posSale).values(r)),
      ...c.bills.map((b) => this.db.insert(t.supplierBill).values(b)),
      this.db.insert(t.customer).values(c.customers),
      ...c.invoices.map((i) => this.db.insert(t.invoice).values(i)),
      ...c.orders.map((o) => this.db.insert(t.salesOrder).values(o)),
      ...c.priceLists.map((l) => this.db.insert(t.priceList).values(l)),
      ...chunks(c.rates.map((x) => ({ ...x, orgId: c.org.id })), 20).map((r) => this.db.insert(t.costRate).values(r)),
      ...chunks(c.periods, 8).map((r) => this.db.insert(t.period).values(r)),
    ];
    await this.db.batch(stmts as [never, ...never[]]);
  }
}

function withoutCreated<T extends { createdAt: unknown }>(row: T): Omit<T, "createdAt"> {
  const copy: Partial<T> = { ...row };
  delete copy.createdAt;
  return copy as Omit<T, "createdAt">;
}
