import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/app/action-form";
import { PrintButton } from "@/components/app/copy";
import { Field, PageHead, dayYear, pg } from "@/components/app/fields";
import { bottleProofGallons } from "@/core/ledger/model";
import { orderNumber, orderTotal } from "@/core/orders/model";
import { money } from "@/core/plant/model";
import { requirePermission } from "../../../lib/company";
import { loadOrders } from "../../../lib/orders";
import { cancelOrderAction, deliverOrderAction } from "../actions";

export const metadata = { title: "Order" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requirePermission("invoice");
  const { orders, customers, lots, today } = await loadOrders(m);
  const o = orders.find((x) => x.id === id);
  if (!o) notFound();
  const c = customers.find((x) => x.id === o.customerId);
  const sku = new Map(m.plant.skus.map((s) => [s.id, s]));
  const code = new Map(lots.map((l) => [l.id, l.code]));
  const bottles = o.lines.reduce((s, l) => s + l.units, 0);
  const proofGallons = o.lines.reduce((s, l) => s + bottleProofGallons(sku.get(l.skuId)?.sizeMl ?? 0, sku.get(l.skuId)?.proof ?? 0, l.units), 0);
  const date = (iso: string) => dayYear(`${iso}T12:00:00Z`);

  return (
    <div>
      <Link href="/app/orders" className="text-sm text-ink-3 hover:text-accent print:hidden">
        All orders
      </Link>
      <PageHead title={c?.name ?? "Unknown customer"} sub={`${orderNumber(o.number)}, ordered ${date(o.orderedOn)}${o.wantedOn ? `, wanted by ${date(o.wantedOn)}` : ""}`}>
        <span className="flex gap-2 print:hidden">
          {o.status === "open" && (
            <Link href={`/app/orders/${o.id}/edit`} className="btn-secondary">
              Change
            </Link>
          )}
          <PrintButton className="btn-secondary">Print pick list</PrintButton>
        </span>
      </PageHead>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="What to pick" className="overflow-x-auto rounded-[14px] bg-card shadow-lift print:shadow-none">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-3">
                <th scope="col" className="px-5 py-3 font-medium">Product</th>
                <th scope="col" className="px-3 py-3 font-medium">From lots</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Bottles</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Price</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {o.lines.map((l, n) => {
                const s = sku.get(l.skuId);
                return (
                  <tr key={`${n}-${l.skuId}`} className="border-t border-line align-top first:border-t-0">
                    <td className="px-5 py-3">
                      <span className="font-medium">{s?.name ?? "A product"}</span>
                      <span className="num block text-xs text-ink-3">{s?.code}</span>
                    </td>
                    <td className="num px-3 py-3 text-ink-2">
                      {l.lots.map((x) => (
                        <span key={x.lotId} className="block">
                          {code.get(x.lotId) ?? "Earlier lot"}: {x.units}
                        </span>
                      ))}
                    </td>
                    <td className="num px-3 py-3 text-right">
                      {l.units}
                      {s && l.units % s.casePack === 0 && <span className="block text-xs text-ink-3">{l.units / s.casePack} × {s.casePack}</span>}
                    </td>
                    <td className="num px-3 py-3 text-right">{money(l.unitCents)}</td>
                    <td className="num px-5 py-3 text-right font-medium">{money(l.units * l.unitCents)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-line-2">
                <th scope="row" colSpan={2} className="px-5 py-3 font-semibold">Total</th>
                <td className="num px-3 py-3 text-right font-semibold">{bottles}</td>
                <td />
                <td className="num px-5 py-3 text-right text-base font-semibold">{money(orderTotal(o))}</td>
              </tr>
            </tfoot>
          </table>
          {o.notes && <p className="border-t border-line px-5 py-3 text-sm whitespace-pre-line text-ink-2">{o.notes}</p>}
        </section>

        <aside className="space-y-4 print:hidden">
          <section className="rounded-[14px] bg-card p-5 shadow-lift">
            {o.status === "open" ? (
              <>
                <h2 className="font-serif text-lg font-semibold">Deliver it</h2>
                <p className="mt-1 text-sm text-ink-2">
                  Records {bottles} bottles ({pg(proofGallons)} PG) as removed taxpaid and issues an invoice for {money(orderTotal(o))}{c?.terms ? `, net ${c.terms} days` : ""}.
                </p>
                <ActionForm action={deliverOrderAction} keep className="mt-4 space-y-3">
                  <input type="hidden" name="id" value={o.id} />
                  <Field label="Delivered on">
                    <input type="date" name="deliveredOn" required defaultValue={today} max={today} className="field num" />
                  </Field>
                  <Submit className="btn-primary w-full" pendingText="Recording…">
                    Mark delivered and invoice
                  </Submit>
                </ActionForm>
              </>
            ) : o.status === "delivered" ? (
              <>
                <span className="stamp">Delivered</span>
                <p className="mt-3 text-sm text-ink-2">{o.deliveredOn && `Delivered ${date(o.deliveredOn)}.`} The invoice and the taxpaid removal are on the books.</p>
                {o.invoiceId && (
                  <Link href={`/app/invoices/${o.invoiceId}`} className="btn-secondary mt-4">
                    Open the invoice
                  </Link>
                )}
              </>
            ) : (
              <p className="text-sm text-ink-2">Cancelled. Its bottles went back to stock.</p>
            )}
          </section>
          {o.status === "open" && (
            <ActionForm action={cancelOrderAction} keep>
              <input type="hidden" name="id" value={o.id} />
              <Submit className="btn-ghost text-bad" pendingText="Cancelling…">
                Cancel the order
              </Submit>
            </ActionForm>
          )}
        </aside>
      </div>
    </div>
  );
}
