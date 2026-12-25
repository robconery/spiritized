import Link from "next/link";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Field, PageHead } from "@/components/app/fields";
import type { PriceList } from "@/core/orders/model";
import { type Sku, money } from "@/core/plant/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../../lib/company";
import { assignPriceListAction, savePriceListAction } from "../actions";

export const metadata = { title: "Price lists" };

export default async function PriceLists() {
  const m = await requirePermission("invoice");
  const app = wire();
  const [lists, customers] = await Promise.all([app.orderReader.priceLists(m.org.id), app.salesReader.customers(m.org.id)]);
  return (
    <div>
      <Link href="/app/orders" className="text-sm text-ink-3 hover:text-accent">
        All orders
      </Link>
      <PageHead title="Price lists" sub="Prices per bottle for a group of customers. A box left empty uses the product's own price." />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          {lists.map((l) => (
            <section key={l.id} aria-label={l.name} className="rounded-[14px] bg-card p-5 shadow-lift">
              <ListForm list={l} skus={m.plant.skus} />
            </section>
          ))}
          <details open={!lists.length} className="rounded-[14px] bg-card p-5 shadow-lift">
            <summary className="cursor-pointer font-serif text-lg font-semibold">New price list</summary>
            <div className="mt-4">
              {m.plant.skus.length ? <ListForm skus={m.plant.skus} /> : <p className="text-sm text-ink-2">Add your products in Setup first.</p>}
            </div>
          </details>
        </div>
        <section aria-labelledby="who" className="rounded-[14px] bg-card p-5 shadow-lift">
          <h2 id="who" className="font-serif text-lg font-semibold">
            Who buys from which list
          </h2>
          {customers.length ? (
            <ul className="mt-3 divide-y divide-line">
              {customers.map((c) => (
                <li key={c.id} className="py-3">
                  <ActionForm action={assignPriceListAction} keep>
                    <input type="hidden" name="customerId" value={c.id} />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1 basis-40 truncate text-sm font-medium">{c.name}</span>
                      <select name="listId" aria-label={`Price list for ${c.name}`} defaultValue={c.priceListId ?? ""} className="field w-44">
                        <option value="">Product prices</option>
                        {lists.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                      <Submit className="btn-ghost">Save</Submit>
                    </div>
                  </ActionForm>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-2">No customers yet. Add them under Invoices.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function ListForm({ list, skus }: { list?: PriceList; skus: Sku[] }) {
  return (
    <ActionForm action={savePriceListAction} keep={!!list} className="space-y-3">
      {list && <input type="hidden" name="id" value={list.id} />}
      <Field label="Name">
        <input name="name" required maxLength={60} defaultValue={list?.name} placeholder="Distributors" className="field" />
      </Field>
      <div className="space-y-2">
        {skus.map((s) => (
          <label key={s.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0">
              <span className="block truncate">{s.name}</span>
              <span className="num text-xs text-ink-3">Own price {money(s.priceCents)}</span>
            </span>
            <input name={`p:${s.id}`} inputMode="decimal" defaultValue={list?.prices[s.id] === undefined ? "" : (list.prices[s.id] / 100).toFixed(2)} className="field num w-28 shrink-0 text-right" />
          </label>
        ))}
      </div>
      <Submit className="btn-secondary">{list ? "Save" : "Add price list"}</Submit>
    </ActionForm>
  );
}
