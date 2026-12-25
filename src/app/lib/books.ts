import { type Entry, monthsFor, wantedEntries } from "@/core/quickbooks/model/entries";
import { type Row, rowOf } from "@/core/quickbooks/model/sync";
import type { BooksSetup } from "@/core/quickbooks/queries";
import { wire } from "@/wiring";
import type { MemberContext } from "./company";
import { loadCompany } from "./load";

/** Every entry QuickBooks should hold for this company and where each one stands. */
export async function booksRows(m: MemberContext, setup: BooksSetup): Promise<Row[]> {
  if (!setup.mapping || !setup.startsOn) return [];
  const app = wire();
  const [i, invoices, customers, links] = await Promise.all([loadCompany(m), app.salesReader.invoices(m.org.id), app.salesReader.customers(m.org.id), app.bookLinks.forRealm(m.org.id, setup.realmId)]);
  const base = { startsOn: setup.startsOn, invoicePrefix: m.org.invoicePrefix, invoices, customers, drafts: i.drafts, bills: i.bills, events: i.events, periods: i.periods, facilities: m.plant.facilities, mapping: setup.mapping, chart: setup.chart, now: i.now };
  const costs = new Map(await Promise.all(monthsFor(base).map(async (x) => [`${x.facilityId}:${x.month}`, await app.monthlyCosts.forMonth(m.org.id, x.facilityId, x.month)] as const)));
  const byKey = new Map(links.map((l) => [`${l.kind}:${l.localId}`, l]));
  return wantedEntries({ ...base, costs }).flatMap((e: Entry) => rowOf(e, byKey.get(`${e.kind}:${e.localId}`), i.now) ?? []);
}
