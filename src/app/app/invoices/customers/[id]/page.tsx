import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/app/action-form";
import { CustomerFields } from "@/components/app/customer-fields";
import { PageHead, day } from "@/components/app/fields";
import { money } from "@/core/plant/model";
import { invoiceNumber, invoiceTotal } from "@/core/sales/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../../../lib/company";
import { changeCustomerAction } from "../../../actions";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requirePermission("invoice");
  const app = wire();
  const [customers, invoices] = await Promise.all([app.salesReader.customers(m.org.id), app.salesReader.invoices(m.org.id)]);
  const c = customers.find((x) => x.id === id);
  if (!c) notFound();
  const theirs = invoices.filter((i) => i.customerId === c.id);
  return (
    <div>
      <Link href="/app/invoices" className="text-sm text-ink-3 hover:text-accent">All invoices</Link>
      <PageHead title={c.name}>
        <Link href={`/app/orders/new?customer=${c.id}`} className="btn-primary">
          New order
        </Link>
        <Link href={`/app/invoices/new?customer=${c.id}`} className="btn-secondary">
          New invoice
        </Link>
      </PageHead>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="inv" className="rounded-[14px] bg-card p-5 shadow-lift">
          <h2 id="inv" className="font-serif text-lg font-semibold">Invoices</h2>
          {theirs.length ? (
            <ul className="mt-3 divide-y divide-line">
              {theirs.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <Link href={`/app/invoices/${i.id}`} className="num font-medium hover:text-accent">
                    {invoiceNumber(m.org.invoicePrefix, i.number)}
                  </Link>
                  <span className="text-ink-3">{day(`${i.issuedOn}T12:00:00Z`)}</span>
                  <span className="text-ink-2 capitalize">{i.status}</span>
                  <span className="num font-medium">{money(invoiceTotal(i))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-2">No invoices for {c.name} yet.</p>
          )}
        </section>
        <section aria-labelledby="edit" className="rounded-[14px] bg-card p-5 shadow-lift">
          <h2 id="edit" className="font-serif text-lg font-semibold">Details</h2>
          <ActionForm action={changeCustomerAction} keep className="mt-3 space-y-3">
            <input type="hidden" name="id" value={c.id} />
            <CustomerFields c={c} />
            <Submit className="btn-primary w-full">Save</Submit>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
