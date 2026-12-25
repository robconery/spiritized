import { ActionForm, Submit } from "@/components/app/action-form";
import { Empty, Field, PageHead, day, pg } from "@/components/app/fields";
import { type Cost, NO_BATCH, NO_MATERIALS, OPENING, PROCESS, barrelKey, bottleCost, costBook, invoiceSales, margins, materialKey, monthlyCost, packKey, rateAt, rateName } from "@/core/costs/model";
import { monthLabel, monthOf, prevMonth } from "@/core/ledger/model";
import { type Sku, money } from "@/core/plant/model";
import { MATERIALS, type MaterialId } from "@/core/reports/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../lib/company";
import { setCostRatesAction } from "./actions";

export const metadata = { title: "Costs" };

export default async function Costs({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const m = await requirePermission("close");
  const sp = await searchParams;
  const app = wire();
  const [events, rates, invoices, customers, till] = await Promise.all([app.ledgerReader.forOrg(m.org.id), app.costRates.forOrg(m.org.id), app.salesReader.invoices(m.org.id), app.salesReader.customers(m.org.id), app.tillSales.forOrg(m.org.id)]);
  const { skus, batches, barrels } = m.plant;
  const month = monthOf(app.now());
  const months = [...new Set(events.map((e) => monthOf(e.happenedAt)))].sort();
  const first = months[0] ?? month;
  const from = sp.from && months.includes(sp.from) ? sp.from : `${month.slice(0, 4)}-01` > first ? `${month.slice(0, 4)}-01` : first;
  const book = costBook(events, rates);
  const rows = margins([...invoiceSales(invoices, new Map(customers.map((c) => [c.id, c.kind]))), ...till].filter((s) => s.on.slice(0, 7) >= from), book, skus);
  const name = new Map(skus.map((s) => [s.id, s.name]));
  const facilityId = m.facility?.id ?? "";
  const cogs = [prevMonth(prevMonth(month)), prevMonth(month), month].map((x) => ({ month: x, cost: monthlyCost(book, facilityId, x) }));
  const lately = book.batches.filter((b) => b.proofGallons > 0).slice(-10).reverse();
  const inBarrels = barrels.reduce((s, b) => s + (book.holding.get(b.id)?.cents ?? 0), 0);
  const aging = barrels.filter((b) => (book.holding.get(b.id)?.pg ?? 0) > 0.05);
  const missing = new Set([...book.bottlings.slice(-12), ...book.sold.slice(-40), ...lately, ...aging.map((b) => book.holding.get(b.id))].flatMap((c) => [...(c?.missing ?? [])]));

  if (!events.length)
    return (
      <div>
        <PageHead title="Costs" sub="What a batch, a barrel and a case cost you, worked out from the ledger." />
        <div className="mt-6">
          <Empty title="Nothing to cost yet" art="barrel">
            Log a mash or bring your barrels over first.
          </Empty>
        </div>
      </div>
    );

  return (
    <div>
      <PageHead title="Costs" sub="What a batch, a barrel and a case cost you, worked out from the ledger. The angels' share stays in the price of what is left." />
      {missing.size > 0 && (
        <div className="mt-6 rounded-[14px] bg-spirit/12 px-5 py-3.5 text-sm text-ink-2 ring-1 ring-spirit/30">
          <b className="font-semibold text-ink">Some costs are too low.</b> Missing: {[...missing].map((k) => missingName(k, skus)).join("; ")}.
        </div>
      )}
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Panel title="Per bottle and per case" note="Your last three bottling runs of each product, weighted by bottles.">
            <Table heads={["Product", "Per bottle", "Per case", "Sells for", ""]}>
              {skus.map((s) => {
                const c = bottleCost(book, s.id);
                return (
                  <tr key={s.id} className="border-t border-line">
                    <td className="py-2.5 pr-3 font-medium">{s.name}</td>
                    <Money c={c ? { cents: c.perBottle, missing: c.missing } : null} />
                    <Money c={c ? { cents: c.perBottle * s.casePack, missing: c.missing } : null} strong />
                    <td className="num py-2.5 pr-3 text-right text-ink-2">{money(s.priceCents)}</td>
                    <td className="num py-2.5 text-right text-xs text-ink-3">{c ? `${s.casePack} a case` : "Not bottled yet"}</td>
                  </tr>
                );
              })}
            </Table>
          </Panel>

          <Panel title="Margin by product and channel" note="Invoiced bottles, and bottles sold on Square at their listed price, less what they cost and their federal excise at the reduced rate.">
            <form className="mb-3 flex flex-wrap items-end gap-2">
              <Field label="Since">
                <select name="from" defaultValue={from} className="field w-44">
                  {[...new Set([from, ...months])].sort().reverse().map((x) => (
                    <option key={x} value={x}>
                      {monthLabel(x)}
                    </option>
                  ))}
                </select>
              </Field>
              <button className="btn-secondary">Show</button>
            </form>
            {rows.length ? (
              <Table heads={["Product", "Bottles", "Sales", "Cost", "Excise", "Margin"]}>
                {rows.map((r) => (
                  <tr key={`${r.skuId}-${r.channel}`} className="border-t border-line">
                    <td className="py-2.5 pr-3">
                      <span className="font-medium">{name.get(r.skuId)}</span>
                      <span className="block text-xs text-ink-3">{r.channel}</span>
                    </td>
                    <td className="num py-2.5 pr-3 text-right">{r.units}</td>
                    <td className="num py-2.5 pr-3 text-right">{money(r.revenueCents)}</td>
                    <Money c={{ cents: r.costCents, missing: r.missing }} />
                    <td className="num py-2.5 pr-3 text-right text-ink-2">{money(r.exciseCents)}</td>
                    <td className="num py-2.5 text-right">
                      <span className={`font-semibold ${r.marginCents < 0 ? "text-bad" : ""}`}>{money(r.marginCents)}</span>
                      <span className="block text-xs text-ink-3">{r.revenueCents ? `${Math.round((r.marginCents / r.revenueCents) * 100)}%` : ""}</span>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <p className="text-sm text-ink-2">No bottles sold since {monthLabel(from)}.</p>
            )}
          </Panel>

          <Panel title="Batches" note="What went in, plus labor and overhead for each proof gallon off the still.">
            {lately.length ? (
              <Table heads={["Batch", "Proof gallons", "Cost", "Per PG"]}>
                {lately.map((b) => {
                  const batch = batches.find((x) => x.id === b.batchId);
                  return (
                    <tr key={b.batchId} className="border-t border-line">
                      <td className="py-2.5 pr-3">
                        <span className="num font-medium">{batch?.code}</span>
                        <span className="block text-xs text-ink-3">
                          {batch?.spirit}
                          {batch && `, ${day(batch.startedAt)}`}
                        </span>
                      </td>
                      <td className="num py-2.5 pr-3 text-right">{pg(b.proofGallons, 1)}</td>
                      <Money c={b} />
                      <Money c={{ cents: b.cents / b.proofGallons, missing: b.missing }} />
                    </tr>
                  );
                })}
              </Table>
            ) : (
              <p className="text-sm text-ink-2">No batch has been distilled yet.</p>
            )}
          </Panel>

          {aging.length > 0 && (
            <Panel title="Barrels" note={`${money(Math.round(inBarrels))} is aging in ${aging.length} barrel${aging.length === 1 ? "" : "s"}.`}>
              <details>
                <summary className="cursor-pointer text-sm font-medium text-accent">Show each barrel</summary>
                <Table heads={["Barrel", "Proof gallons", "Cost", "Per PG"]}>
                  {aging.map((b) => {
                    const c = book.holding.get(b.id);
                    if (!c) return null;
                    return (
                      <tr key={b.id} className="border-t border-line">
                        <td className="num py-2 pr-3 font-medium">{b.number}</td>
                        <td className="num py-2 pr-3 text-right">{pg(c.pg, 1)}</td>
                        <Money c={c} />
                        <Money c={{ cents: c.cents / c.pg, missing: c.missing }} />
                      </tr>
                    );
                  })}
                </Table>
              </details>
            </Panel>
          )}
        </div>

        <aside className="space-y-5">
          <section aria-labelledby="cogs" className="rounded-[14px] bg-char p-5 text-[#f4efe6]">
            <h2 id="cogs" className="text-sm font-medium text-[#cbbfae]">
              Cost of goods that left bond
            </h2>
            <dl className="mt-3 space-y-2">
              {cogs.map((x) => (
                <div key={x.month} className="flex items-baseline justify-between gap-3">
                  <dt className="text-sm text-[#cbbfae]">{monthLabel(x.month, "short")}</dt>
                  <dd className={`num font-semibold ${x.month === month ? "text-2xl" : ""}`}>
                    {x.cost ? money(x.cost.cogsCents) : "None"}
                    {x.cost && !x.cost.complete && <span className="ml-1 align-super text-xs text-spirit">low</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <Prices skus={skus} rates={rates} first={rates.length ? month : first} month={month} missing={missing} />
        </aside>
      </div>
    </div>
  );
}

const missingName = (key: string, skus: Sku[]) => (key === NO_BATCH ? "a still run that named no mash" : key === NO_MATERIALS ? "a mash logged without its grain" : `the price of ${rateName(key, skus).replace(/^A /, "a ")}`);

function Panel({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[14px] bg-card p-5 shadow-lift">
      <h2 className="font-serif text-lg font-semibold">{title}</h2>
      <p className="mt-0.5 mb-3 text-sm text-ink-2">{note}</p>
      {children}
    </section>
  );
}

function Table({ heads, children }: { heads: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[460px] text-sm">
        <thead>
          <tr className="text-xs text-ink-3">
            {heads.map((h, n) => (
              <th key={h || n} scope="col" className={`py-2 font-medium ${n ? "text-right" : "text-left"} ${n < heads.length - 1 ? "pr-3" : ""}`}>
                {h || <span className="sr-only">Note</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** An amount, marked when a price behind it is missing. */
function Money({ c, strong = false }: { c: Cost | null; strong?: boolean }) {
  return (
    <td className={`num py-2.5 pr-3 text-right ${strong ? "font-semibold" : ""}`}>
      {c ? money(Math.round(c.cents)) : "–"}
      {c && c.missing.size > 0 && <span className="block text-xs font-normal text-warn">or more</span>}
    </td>
  );
}

function Prices({ skus, rates, first, month, missing }: { skus: Sku[]; rates: { key: string; dollars: number; from: string }[]; first: string; month: string; missing: Set<string> }) {
  const groups: [string, string[]][] = [
    ["What goes in", (Object.keys(MATERIALS) as MaterialId[]).map(materialKey)],
    ["Barrels", [barrelKey("new"), barrelKey("used")]],
    ["Bottle, closure and label", skus.map((s) => packKey(s.id))],
    ["The rest", [PROCESS, OPENING]],
  ];
  const label = (k: string) => (k.startsWith("pack:") ? (skus.find((s) => packKey(s.id) === k)?.name ?? "") : rateName(k, skus));
  return (
    <section aria-labelledby="prices" className="rounded-[14px] bg-card p-5 shadow-lift">
      <h2 id="prices" className="font-serif text-lg font-semibold">
        What you pay
      </h2>
      <p className="mt-1 text-sm text-ink-2">In dollars. Change a price when it changes; earlier months keep the old one.</p>
      <ActionForm action={setCostRatesAction} keep className="mt-4 space-y-5">
        <Field label="From the month">
          <input type="month" name="from" required defaultValue={first} className="field" />
        </Field>
        {groups.map(([title, keys]) => (
          <fieldset key={title} className="space-y-2">
            <legend className="mb-2 text-[13px] font-semibold text-ink-2">{title}</legend>
            {keys.map((k) => {
              const now = rateAt(rates, k, month);
              return (
                <label key={k} className="flex items-center justify-between gap-3 text-sm">
                  <span className={`min-w-0 ${missing.has(k) ? "font-medium text-warn" : ""}`}>{label(k)}</span>
                  <input name={`c:${k}`} inputMode="decimal" placeholder={now === null ? "" : String(now)} autoComplete="off" className="field num w-24 shrink-0 text-right" />
                </label>
              );
            })}
          </fieldset>
        ))}
        <Submit className="btn-primary w-full">Save prices</Submit>
      </ActionForm>
    </section>
  );
}
