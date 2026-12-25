import Link from "next/link";
import { Empty, PageHead } from "@/components/app/fields";
import { InvoiceForm } from "@/components/app/invoice-form";
import { freeUnits, lotsOf } from "@/core/orders/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../../lib/company";

export const metadata = { title: "New invoice" };

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const m = await requirePermission("invoice");
  const { customer } = await searchParams;
  const app = wire();
  const [customers, events, orders] = await Promise.all([app.salesReader.customers(m.org.id), app.ledgerReader.forOrg(m.org.id), app.orderReader.orders(m.org.id)]);
  const facility = m.facility;
  if (!facility) return <Empty title="Add a facility first">Invoices ship from a facility. Add one in Setup.</Empty>;
  if (!customers.length)
    return (
      <div>
        <PageHead title="New invoice" />
        <div className="mt-6">
          <Empty title="Add a customer first">
            <Link href="/app/invoices#customers" className="font-medium text-accent">Add your first customer</Link>, then write the invoice.
          </Empty>
        </div>
      </div>
    );
  // Bottles kept for open orders aren't free to invoice.
  const lots = lotsOf(events, m.plant.skus, orders);
  return (
    <div>
      <Link href="/app/invoices" className="text-sm text-ink-3 hover:text-accent">All invoices</Link>
      <PageHead title="New invoice" sub="Saved as a draft. Nothing is recorded until you issue it." />
      <div className="mt-6">
        <InvoiceForm
          customers={customers.map((c) => ({ id: c.id, name: c.name, terms: c.terms }))}
          skus={m.plant.skus.map((s) => ({ id: s.id, name: s.name, priceCents: s.priceCents, onHand: freeUnits(lots, facility.id, s.id) }))}
          facilities={m.plant.facilities.map((f) => ({ id: f.id, name: f.name }))}
          initial={{ customerId: customers.some((c) => c.id === customer) ? (customer ?? "") : "", facilityId: facility.id, issuedOn: app.now().toISOString().slice(0, 10), notes: "", removeTaxpaid: true, lines: [] }}
        />
      </div>
    </div>
  );
}
