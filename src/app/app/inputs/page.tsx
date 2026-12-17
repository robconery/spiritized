import Link from "next/link";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Field, PageHead, day } from "@/components/app/fields";
import { money } from "@/core/plant/model";
import { requirePermission } from "../../lib/company";
import { loadCompany } from "../../lib/load";
import { addBillAction, importPosAction } from "../actions";

export const metadata = { title: "What the agents read" };

export default async function Inputs() {
  const m = await requirePermission("approve");
  const i = await loadCompany(m);
  const facility = m.facility;
  const skuName = new Map(m.plant.skus.map((s) => [s.id, s.name]));
  const posDays = new Map<string, number>();
  for (const p of i.pos.filter((x) => x.facilityId === facility?.id)) posDays.set(p.soldOn.slice(0, 7), (posDays.get(p.soldOn.slice(0, 7)) ?? 0) + p.units);
  const codes = m.plant.skus.map((s) => s.code).slice(0, 3);
  const today = i.now.toISOString().slice(0, 10);

  return (
    <div>
      <Link href="/app" className="text-sm text-ink-3 hover:text-accent">Inbox</Link>
      <PageHead title="What the agents read" sub="Point-of-sale exports and supplier invoices. The agents compare them with the ledger and draft what is missing." />

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="pos" className="rounded-[14px] bg-card p-5 shadow-lift">
          <h2 id="pos" className="font-serif text-lg font-semibold">Tasting room sales</h2>
          <p className="mt-1 text-sm text-ink-2">Export a CSV from your point of sale with the columns date, sku, units and channel. The Reconciler matches it against bottles recorded as removed taxpaid.</p>
          <ActionForm action={importPosAction} className="mt-4 space-y-3">
            <input type="hidden" name="facilityId" value={facility?.id ?? ""} />
            <Field label="CSV file">
              <input type="file" name="file" accept=".csv,text/csv" className="field file:mr-3 file:rounded-md file:border-0 file:bg-sunk-2 file:px-3 file:py-1.5 file:text-sm" />
            </Field>
            <Field label="Or paste it">
              <textarea
                name="csv"
                rows={5}
                className="field num text-[13px]"
                placeholder={`date,sku,units,channel\n${today},${codes[0] ?? "SKU-750"},6,tasting room\n${today},${codes[1] ?? "SKU-375"},2,tasting room`}
              />
            </Field>
            <Submit>Import sales</Submit>
          </ActionForm>
          {posDays.size > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="lbl">Imported so far</p>
              <ul className="mt-2 space-y-1 text-sm">
                {[...posDays.entries()]
                  .sort()
                  .reverse()
                  .slice(0, 6)
                  .map(([month, units]) => (
                    <li key={month} className="flex justify-between">
                      <span className="text-ink-2">{new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
                      <span className="num">{units} bottles</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </section>

        <section aria-labelledby="bill" className="rounded-[14px] bg-card p-5 shadow-lift">
          <h2 id="bill" className="font-serif text-lg font-semibold">Supplier invoice</h2>
          <p className="mt-1 text-sm text-ink-2">Type the lines from a grain, bottle or freight bill. The Capture agent drafts the receipt and flags price jumps and lines with no account.</p>
          <ActionForm action={addBillAction} className="mt-4 grid grid-cols-2 gap-3">
            <input type="hidden" name="facilityId" value={facility?.id ?? ""} />
            <Field label="Supplier" className="col-span-2">
              <input name="supplier" required className="field" />
            </Field>
            <Field label="Their invoice number">
              <input name="reference" className="field num" />
            </Field>
            <Field label="Invoice date">
              <input name="billedOn" type="date" required defaultValue={today} className="field num" />
            </Field>
            <Field label="Lines" hint="One per line: item, qty, unit, unit price, account (optional)" className="col-span-2">
              <textarea name="lines" rows={4} required className="field num text-[13px]" placeholder={"Malted barley, 40, bag, 34.50, Raw materials\nFreight, 1, each, 85.00"} />
            </Field>
            <div className="col-span-2">
              <Submit>Add supplier invoice</Submit>
            </div>
          </ActionForm>
          {i.bills.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="lbl">Recent invoices</p>
              <ul className="mt-2 divide-y divide-line text-sm">
                {i.bills.slice(0, 6).map((b) => (
                  <li key={b.id} className="flex justify-between gap-3 py-1.5">
                    <span className="min-w-0 truncate">
                      {b.supplier} <span className="text-ink-3">· {day(`${b.billedOn}T12:00:00Z`)}</span>
                    </span>
                    <span className="num shrink-0">{money(b.lines.reduce((s, l) => s + Math.round(l.qty * l.unitCents), 0))}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
      {skuName.size === 0 && <p className="mt-4 text-sm text-warn">Add your products in Setup first, so sales can be matched to them.</p>}
    </div>
  );
}
