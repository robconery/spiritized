import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/app/action-form";
import { PrintButton } from "@/components/app/copy";
import { dayYear } from "@/components/app/fields";
import { money } from "@/core/plant/model";
import { invoiceNumber, invoiceTotal, isOverdue, lineTotal } from "@/core/sales/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../../lib/company";
import { issueInvoiceAction, paidInvoiceAction, voidInvoiceAction } from "../../actions";

export const metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requirePermission("invoice");
  const app = wire();
  const [customers, invoices] = await Promise.all([app.salesReader.customers(m.org.id), app.salesReader.invoices(m.org.id)]);
  const inv = invoices.find((i) => i.id === id);
  if (!inv) notFound();
  const c = customers.find((x) => x.id === inv.customerId);
  const facility = m.plant.facilities.find((f) => f.id === inv.facilityId);
  const today = app.now().toISOString().slice(0, 10);
  const overdue = isOverdue(inv, today);
  const number = invoiceNumber(m.org.invoicePrefix, inv.number);
  const date = (iso: string) => dayYear(`${iso}T12:00:00Z`);
  const bottles = inv.lines.filter((l) => l.skuId).reduce((s, l) => s + l.qty, 0);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/app/invoices" className="text-sm text-ink-3 hover:text-accent">All invoices</Link>
        <div className="flex flex-wrap items-center gap-2">
          {inv.status === "draft" && (
            <>
              <Link href={`/app/invoices/${inv.id}/edit`} className="btn-secondary">
                Edit
              </Link>
              <ActionForm action={issueInvoiceAction} keep>
                <input type="hidden" name="id" value={inv.id} />
                <Submit className="btn-primary" pendingText="Issuing…">
                  Issue invoice
                </Submit>
              </ActionForm>
            </>
          )}
          {inv.status === "issued" && (
            <ActionForm action={paidInvoiceAction} keep className="flex items-center gap-2">
              <input type="hidden" name="id" value={inv.id} />
              <label className="sr-only" htmlFor="paidOn">Paid on</label>
              <input id="paidOn" type="date" name="paidOn" defaultValue={today} className="field num w-40" />
              <Submit className="btn-primary">Mark paid</Submit>
            </ActionForm>
          )}
          <PrintButton>Print or save PDF</PrintButton>
        </div>
      </div>

      {inv.status === "draft" && (
        <p className="mb-4 rounded-lg bg-sunk px-4 py-2.5 text-sm text-ink-2 print:hidden">
          Draft. {inv.removeTaxpaid && bottles ? `Issuing records ${bottles} bottle${bottles === 1 ? "" : "s"} as removed taxpaid from ${facility?.name ?? "the facility"}.` : "Issuing records nothing in the ledger."}
        </p>
      )}

      <article className="mx-auto max-w-[820px] rounded-[6px] bg-card px-8 py-10 shadow-lift-hi sm:px-14 sm:py-14 print:max-w-none print:rounded-none print:px-0 print:py-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="font-serif text-2xl font-semibold tracking-[-0.01em]">{m.org.name}</p>
            {m.org.address && <p className="mt-1 text-sm whitespace-pre-line text-ink-2">{m.org.address}</p>}
            {facility?.registry && <p className="num mt-1 text-xs text-ink-3">{facility.registry}</p>}
          </div>
          <div className="text-right">
            <p className="text-xs font-medium tracking-[0.14em] text-ink-3 uppercase">Invoice</p>
            <p className="num mt-1 text-2xl font-semibold">{number}</p>
            <StatusMark status={overdue ? "overdue" : inv.status} />
          </div>
        </header>

        <div className="mt-10 grid gap-6 border-y border-line py-6 sm:grid-cols-[1fr_auto]">
          <div>
            <p className="text-xs font-medium text-ink-3">Bill to</p>
            <p className="mt-1 font-semibold">{c?.name ?? "Unknown customer"}</p>
            {c?.address && <p className="text-sm whitespace-pre-line text-ink-2">{c.address}</p>}
            {c?.email && <p className="text-sm text-ink-2">{c.email}</p>}
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-sm sm:text-right">
            <dt className="text-ink-3">Date</dt>
            <dd className="num">{date(inv.issuedOn)}</dd>
            <dt className="text-ink-3">Due</dt>
            <dd className={`num ${overdue ? "font-semibold text-bad" : ""}`}>{date(inv.dueOn)}</dd>
            {inv.paidOn && (
              <>
                <dt className="text-ink-3">Paid</dt>
                <dd className="num">{date(inv.paidOn)}</dd>
              </>
            )}
          </dl>
        </div>

        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-3">
              <th scope="col" className="pb-2 font-medium">Description</th>
              <th scope="col" className="pb-2 text-right font-medium">Qty</th>
              <th scope="col" className="pb-2 text-right font-medium">Unit price</th>
              <th scope="col" className="pb-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {inv.lines.map((l, n) => (
              <tr key={`${n}-${l.description}`} className="border-t border-line">
                <td className="py-3 pr-3">{l.description}</td>
                <td className="num py-3 text-right">{l.qty}</td>
                <td className="num py-3 text-right">{money(l.unitCents)}</td>
                <td className="num py-3 text-right font-medium">{money(lineTotal(l))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-ink">
              <th scope="row" colSpan={3} className="pt-4 text-right font-semibold">
                Total due
              </th>
              <td className="num pt-4 text-right text-xl font-semibold">{money(inv.status === "paid" ? 0 : invoiceTotal(inv))}</td>
            </tr>
            {inv.status === "paid" && (
              <tr>
                <td colSpan={4} className="pt-1 text-right text-xs text-ink-3">
                  {money(invoiceTotal(inv))} received with thanks
                </td>
              </tr>
            )}
          </tfoot>
        </table>

        {inv.notes && <p className="mt-10 text-sm whitespace-pre-line text-ink-2">{inv.notes}</p>}
        <p className="mt-10 text-xs text-ink-3">Prices include federal excise tax. {c?.terms ? `Payment terms: net ${c.terms} days.` : "Payment due on receipt."}</p>
      </article>

      {inv.status !== "void" && inv.status !== "draft" && (
        <div className="mx-auto mt-6 max-w-[820px] print:hidden">
          <details className="rounded-[14px] bg-card px-5 py-3 shadow-lift">
            <summary className="cursor-pointer text-sm font-medium text-ink-2">Void this invoice</summary>
            <ActionForm action={voidInvoiceAction} keep className="mt-3">
              <input type="hidden" name="id" value={inv.id} />
              <p className="text-sm text-ink-2">Voiding keeps the number and marks it void. If issuing recorded a taxpaid removal, it is reversed. To change an issued invoice, void it and write a new one.</p>
              <Submit className="btn-danger mt-3">Void {number}</Submit>
            </ActionForm>
          </details>
        </div>
      )}
      <p className="mx-auto mt-4 max-w-[820px] text-xs text-ink-3 print:hidden">Created by {inv.createdBy}.</p>
    </div>
  );
}

function StatusMark({ status }: { status: string }) {
  if (status === "issued" || status === "draft") return status === "draft" ? <p className="mt-2 text-xs font-medium text-ink-3 uppercase">Draft</p> : null;
  const tone = status === "paid" ? "text-good border-good" : status === "overdue" ? "text-bad border-bad" : "text-ink-3 border-ink-4";
  return <p className={`mt-3 inline-block -rotate-3 rounded border-2 px-2.5 py-0.5 text-sm font-bold tracking-[0.12em] uppercase ${tone}`}>{status}</p>;
}
