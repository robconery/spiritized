import Link from "next/link";
import { ActionForm, Submit } from "@/components/app/action-form";
import { CustomerFields } from "@/components/app/customer-fields";
import { Empty, PageHead, day } from "@/components/app/fields";
import { money } from "@/core/plant/model";
import { CUSTOMER_KINDS, type InvoiceStatus, invoiceNumber, invoiceTotal, isOverdue } from "@/core/sales/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../lib/company";
import { addCustomerAction } from "../actions";

export const metadata = { title: "Invoices" };

const SHOWS = ["all", "draft", "issued", "overdue", "paid", "void"] as const;
type Show = (typeof SHOWS)[number];
const CHIP: Record<InvoiceStatus | "overdue", string> = {
  draft: "bg-sunk text-ink-2",
  issued: "bg-slate/12 text-slate",
  overdue: "bg-bad/10 text-bad",
  paid: "bg-good/12 text-good",
  void: "bg-sunk text-ink-4 line-through",
};

export default async function Invoices({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const m = await requirePermission("invoice");
  const { show: raw } = await searchParams;
  const show: Show = SHOWS.includes(raw as Show) ? (raw as Show) : "all";
  const app = wire();
  const [customers, invoices] = await Promise.all([app.salesReader.customers(m.org.id), app.salesReader.invoices(m.org.id)]);
  const today = app.now().toISOString().slice(0, 10);
  const nameOf = new Map(customers.map((c) => [c.id, c.name]));
  const state = (i: (typeof invoices)[number]) => (isOverdue(i, today) ? "overdue" : i.status);
  const rows = invoices.filter((i) => show === "all" || state(i) === show);
  const open = invoices.filter((i) => i.status === "issued");
  const overdue = open.filter((i) => isOverdue(i, today));
  const owedBy = new Map<string, number>();
  for (const i of open) owedBy.set(i.customerId, (owedBy.get(i.customerId) ?? 0) + invoiceTotal(i));

  return (
    <div>
      <PageHead title="Invoices" sub="Write it, print it or save it as a PDF, and mark it paid when the money comes in.">
        <Link href="/app/invoices/new" className="btn-primary">
          New invoice
        </Link>
      </PageHead>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Waiting to be paid" value={money(open.reduce((s, i) => s + invoiceTotal(i), 0))} note={`${open.length} invoice${open.length === 1 ? "" : "s"}`} />
        <Stat label="Overdue" value={money(overdue.reduce((s, i) => s + invoiceTotal(i), 0))} note={`${overdue.length} invoice${overdue.length === 1 ? "" : "s"}`} tone={overdue.length ? "bad" : undefined} />
        <Stat label="Drafts" value={String(invoices.filter((i) => i.status === "draft").length)} note="not sent yet" />
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="list">
          <h2 id="list" className="sr-only">Invoice list</h2>
          <nav aria-label="Filter invoices" className="mb-3 flex flex-wrap gap-1.5">
            {SHOWS.map((s) => (
              <Link
                key={s}
                href={s === "all" ? "/app/invoices" : `/app/invoices?show=${s}`}
                aria-current={show === s ? "page" : undefined}
                className={`inline-flex min-h-10 items-center rounded-full px-3.5 text-sm capitalize ${show === s ? "bg-char text-paper" : "bg-sunk text-ink-2 hover:bg-sunk-2"}`}
              >
                {s}
              </Link>
            ))}
          </nav>
          {rows.length ? (
            <div className="overflow-x-auto rounded-[14px] bg-card shadow-lift">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-ink-3">
                    <th scope="col" className="px-5 py-3 font-medium">Number</th>
                    <th scope="col" className="px-3 py-3 font-medium">Customer</th>
                    <th scope="col" className="px-3 py-3 font-medium">Date</th>
                    <th scope="col" className="px-3 py-3 font-medium">Status</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((i) => {
                    const s = state(i);
                    return (
                      <tr key={i.id} className="border-t border-line first:border-t-0 hover:bg-sunk/60">
                        <td className="px-5 py-3">
                          <Link href={`/app/invoices/${i.id}`} className="num font-semibold hover:text-accent">
                            {invoiceNumber(m.org.invoicePrefix, i.number)}
                          </Link>
                        </td>
                        <td className="px-3 py-3">{nameOf.get(i.customerId) ?? "Unknown customer"}</td>
                        <td className="px-3 py-3 text-ink-2">{day(`${i.issuedOn}T12:00:00Z`)}</td>
                        <td className="px-3 py-3">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${CHIP[s]}`}>{s}</span>
                        </td>
                        <td className="num px-5 py-3 text-right font-medium">{money(invoiceTotal(i))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title={show === "all" ? "No invoices yet" : `No ${show} invoices`} art={show === "all" ? "bottle" : undefined}
              action={
                show === "all" ? (
                  <Link href="/app/invoices/new" className="btn-secondary">
                    Write an invoice
                  </Link>
                ) : undefined
              }
            >
              {show === "all" ? "Write your first invoice. It stays a draft until you issue it." : "Try another filter."}
            </Empty>
          )}
        </section>

        <aside id="customers" aria-labelledby="cust" className="space-y-5">
          <section className="rounded-[14px] bg-card p-5 shadow-lift">
            <h2 id="cust" className="font-serif text-lg font-semibold">Customers</h2>
            {customers.length ? (
              <ul className="mt-3 divide-y divide-line">
                {customers.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <Link href={`/app/invoices/customers/${c.id}`} className="block truncate font-medium hover:text-accent">
                        {c.name}
                      </Link>
                      <span className="text-xs text-ink-3">
                        {CUSTOMER_KINDS[c.kind]} · {c.terms ? `net ${c.terms}` : "due on receipt"}
                      </span>
                    </span>
                    {owedBy.get(c.id) ? <span className="num shrink-0 text-sm text-ink-2">{money(owedBy.get(c.id) ?? 0)} owed</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-2">No customers yet. Add the distributors, bars and shops you sell to.</p>
            )}
          </section>
          <section aria-labelledby="addc" className="rounded-[14px] bg-card p-5 shadow-lift">
            <h2 id="addc" className="font-serif text-lg font-semibold">Add a customer</h2>
            <ActionForm action={addCustomerAction} className="mt-3 space-y-3">
              <CustomerFields />
              <Submit className="btn-primary w-full">Add customer</Submit>
            </ActionForm>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: string; note: string; tone?: "bad" }) {
  return (
    <div className="rounded-[14px] bg-card px-5 py-4 shadow-lift">
      <p className="text-xs font-medium text-ink-3">{label}</p>
      <p className={`num mt-1 text-2xl font-semibold tracking-[-0.02em] ${tone === "bad" ? "text-bad" : ""}`}>{value}</p>
      <p className="text-xs text-ink-3">{note}</p>
    </div>
  );
}
