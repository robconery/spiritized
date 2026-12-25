import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHead } from "@/components/app/fields";
import { InvoiceForm } from "@/components/app/invoice-form";
import { freeUnits, lotsOf } from "@/core/orders/model";
import { invoiceNumber } from "@/core/sales/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../../../lib/company";

export const metadata = { title: "Edit invoice" };

export default async function EditInvoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requirePermission("invoice");
  const app = wire();
  const [customers, invoices, events, orders] = await Promise.all([app.salesReader.customers(m.org.id), app.salesReader.invoices(m.org.id), app.ledgerReader.forOrg(m.org.id), app.orderReader.orders(m.org.id)]);
  const inv = invoices.find((i) => i.id === id);
  if (!inv) notFound();
  if (inv.status !== "draft") redirect(`/app/invoices/${inv.id}`);
  const lots = lotsOf(events, m.plant.skus, orders);
  return (
    <div>
      <Link href={`/app/invoices/${inv.id}`} className="text-sm text-ink-3 hover:text-accent">Back to the invoice</Link>
      <PageHead title={`Edit ${invoiceNumber(m.org.invoicePrefix, inv.number)}`} />
      <div className="mt-6">
        <InvoiceForm
          id={inv.id}
          customers={customers.map((c) => ({ id: c.id, name: c.name, terms: c.terms }))}
          skus={m.plant.skus.map((s) => ({ id: s.id, name: s.name, priceCents: s.priceCents, onHand: freeUnits(lots, inv.facilityId, s.id) }))}
          facilities={m.plant.facilities.map((f) => ({ id: f.id, name: f.name }))}
          initial={{ customerId: inv.customerId, facilityId: inv.facilityId, issuedOn: inv.issuedOn, notes: inv.notes ?? "", removeTaxpaid: inv.removeTaxpaid, lines: inv.lines }}
        />
      </div>
    </div>
  );
}
