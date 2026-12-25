"use client";

import { useState } from "react";
import { saveOrderAction } from "@/app/app/orders/actions";
import { ActionForm, Submit } from "./action-form";
import { Field } from "./fields";

type Lot = { id: string; code: string; free: number };
type Product = { id: string; name: string; casePack: number; lots: Lot[] };
type Customer = { id: string; name: string; prices: Record<string, number> };
type Line = { key: number; skuId: string; units: string; price: string; lotId: string };

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** The order editor. The customer's price list fills the price, and each line shows what is free to sell. */
export function OrderForm({ id, customers, products, facilityId, initial }: { id?: string; customers: Customer[]; products: Product[]; facilityId: string; initial: { customerId: string; orderedOn: string; wantedOn: string; notes: string; lines: Omit<Line, "key">[] } }) {
  const [customerId, setCustomerId] = useState(initial.customerId);
  const [lines, setLines] = useState<Line[]>(() => (initial.lines.length ? initial.lines : [{ skuId: "", units: "", price: "", lotId: "" }]).map((l, key) => ({ ...l, key })));
  const list = customers.find((c) => c.id === customerId)?.prices ?? {};
  const change = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const centsOf = (l: Line) => (l.price ? Math.round(Number(l.price) * 100) : (list[l.skuId] ?? 0));
  const total = lines.reduce((s, l) => s + (Number(l.units) || 0) * centsOf(l), 0);

  return (
    <ActionForm action={saveOrderAction} keep className="space-y-6">
      {id && <input type="hidden" name="id" value={id} />}
      <input type="hidden" name="facilityId" value={facilityId} />
      <div className="grid gap-4 rounded-[14px] bg-card p-5 shadow-lift sm:grid-cols-3">
        <Field label="Customer">
          <select name="customerId" required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="field">
            <option value="">Pick a customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ordered on">
          <input type="date" name="orderedOn" required defaultValue={initial.orderedOn} className="field num" />
        </Field>
        <Field label="Wanted by">
          <input type="date" name="wantedOn" defaultValue={initial.wantedOn} className="field num" />
        </Field>
      </div>

      <div className="rounded-[14px] bg-card shadow-lift">
        <ul className="divide-y divide-line">
          {lines.map((l, n) => {
            const p = products.find((x) => x.id === l.skuId);
            const free = p?.lots.filter((x) => !l.lotId || x.id === l.lotId).reduce((s, x) => s + x.free, 0) ?? 0;
            const units = Number(l.units) || 0;
            const short = p && units > free;
            return (
              <li key={l.key} className="grid grid-cols-2 items-start gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_100px_minmax(0,190px)_120px_100px_44px]">
                <Field label="Product" className="col-span-2 md:col-span-1">
                  <select name={`l${n}_sku`} value={l.skuId} onChange={(e) => change(l.key, { skuId: e.target.value, price: "", lotId: "" })} className="field">
                    <option value="">Pick a product</option>
                    {products.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                  {p && <span className={`num mt-1 block text-xs ${short ? "font-medium text-bad" : "text-ink-3"}`}>{free} free to sell</span>}
                </Field>
                <Field label="Bottles">
                  <input name={`l${n}_units`} inputMode="numeric" value={l.units} onChange={(e) => change(l.key, { units: e.target.value })} className="field num text-right" />
                  {p && units > 0 && units % p.casePack === 0 && (
                    <span className="num mt-1 block text-right text-xs text-ink-3">
                      {units / p.casePack} case{units === p.casePack ? "" : "s"}
                    </span>
                  )}
                </Field>
                <Field label="Lot">
                  <select name={`l${n}_lot`} value={l.lotId} onChange={(e) => change(l.key, { lotId: e.target.value })} className="field">
                    <option value="">Oldest first</option>
                    {p?.lots.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.code} ({x.free})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Price a bottle">
                  <input name={`l${n}_price`} inputMode="decimal" value={l.price} placeholder={p ? ((list[p.id] ?? 0) / 100).toFixed(2) : ""} onChange={(e) => change(l.key, { price: e.target.value })} className="field num text-right" />
                </Field>
                <p className="self-end pb-2.5 text-right">
                  <span className="num font-medium">{usd(units * centsOf(l))}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls))}
                  className="grid size-11 place-items-center self-end justify-self-end rounded-lg text-ink-3 hover:bg-sunk hover:text-bad"
                  aria-label={`Remove line ${n + 1}`}
                >
                  <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8}>
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
          <button type="button" onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, skuId: "", units: "", price: "", lotId: "" }])} className="btn-secondary">
            Add a line
          </button>
          <p className="text-sm">
            <span className="text-ink-3">Total </span>
            <b className="num text-lg">{usd(total)}</b>
          </p>
        </div>
      </div>

      <div className="rounded-[14px] bg-card p-5 shadow-lift">
        <Field label="Notes" hint="Printed on the pick list and carried to the invoice.">
          <textarea name="notes" rows={2} defaultValue={initial.notes} className="field" />
        </Field>
      </div>
      <div className="flex justify-end">
        <Submit className="btn-primary min-w-40">{id ? "Save changes" : "Save and reserve the bottles"}</Submit>
      </div>
    </ActionForm>
  );
}
