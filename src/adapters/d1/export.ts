import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { RawRecords } from "../../core/export/model";
import type { RecordsReader } from "../../core/export/queries";
import * as s from "../../db/schema";

/** What goes in the export, by the name its sheet gets. A spec checks that no table of a company is forgotten. */
export const EXPORTED = {
  facilities: s.facility,
  tanks: s.vessel,
  barrels: s.barrel,
  batches: s.batch,
  products: s.sku,
  "ledger-entries": s.ledgerEvent,
  drafts: s.draft,
  months: s.period,
  "pos-sales": s.posSale,
  "supplier-bills": s.supplierBill,
  "imported-files": s.importFile,
  switch: s.migration,
  customers: s.customer,
  invoices: s.invoice,
  orders: s.salesOrder,
  "price-lists": s.priceList,
  prices: s.costRate,
  "square-setup": s.squareSetup,
  "square-items": s.squareItem,
  "square-orders": s.squareOrder,
  "tasting-room-moves": s.shelfMove,
  "quickbooks-setup": s.qboSetup,
  "quickbooks-entries": s.qboLink,
} as const;

/** Tables of a company that stay out, and why. */
export const LEFT_OUT: Record<string, string> = {
  subscription: "billing state; Stripe's portal has the invoices",
  founding_hold: "a checkout in progress",
  membership: "exported as `team`, with names",
  invite: "exported as `invites`, without ids",
  admin_invite: "Proofline's own list",
  api_key: "secret",
  ai_key: "secret",
  connection: "secret",
  connect_state: "secret",
  oauth_code: "secret",
  oauth_token: "secret",
};

/** Query: every record of one company, straight from its tables. */
export class D1RecordsReader implements RecordsReader {
  constructor(private readonly db: DrizzleD1Database) {}

  async allOf(orgId: string): Promise<RawRecords> {
    const [tables, company, team, invites] = await Promise.all([
      Promise.all(Object.entries(EXPORTED).map(async ([name, table]) => [name, await this.db.select().from(table).where(eq(table.orgId, orgId))] as const)),
      this.db.select({ id: s.org.id, name: s.org.name, address: s.org.address, invoicePrefix: s.org.invoicePrefix, createdAt: s.org.createdAt }).from(s.org).where(eq(s.org.id, orgId)),
      this.db.select({ name: s.user.name, email: s.user.email, role: s.membership.role, since: s.membership.createdAt }).from(s.membership).innerJoin(s.user, eq(s.user.id, s.membership.userId)).where(eq(s.membership.orgId, orgId)),
      this.db.select({ email: s.invite.email, role: s.invite.role, invitedAt: s.invite.createdAt, acceptedAt: s.invite.acceptedAt }).from(s.invite).where(eq(s.invite.orgId, orgId)),
    ]);
    return { company, team, invites, ...Object.fromEntries(tables) };
  }
}
