"use client";

import { useState } from "react";
import { saveInvoiceAction } from "@/app/app/actions";
import { ActionForm, Submit } from "./action-form";

type Option = { id: string; name: string };
type SkuOption = Option & { priceCents: number; onHand: number | null };
type Line = { key: number; skuId: string; description: string; qty: string; price: string };

/** The invoice editor: customer, date and lines. Picking a product fills its name and price. */
export function InvoiceForm({
  id,
  customers,
  skus,
  facilities,
  initial,
}: {
  id?: string;
  customers: (Option & { terms: number })[];
  skus: SkuOption[];
  facilities: Option[];
  initial: { customerId: string; facilityId: string; issuedOn: string; notes: string; removeTaxpaid: boolean; lines: { skuId: string | null; description: string; qty: number; unitCents: number }[] };
}) {
  const [lines, setLines] = useState<Line[]>(() =>
    (initial.lines.length ? initial.lines : [{ skuId: null, description: "", qty: 0, unitCents: 0 }]).map((l, n) => ({
      key: n,
      skuId: l.skuId ?? "",
      description: l.description,
      qty: l.qty ? String(l.qty) : "",
      price: l.unitCents || l.description ? (l.unitCents / 100).toFixed(2) : "",
    })),
  );
  const [customerId, setCustomerId] = useState(initial.customerId);
  const total = lines.reduce((s, l) => s + Math.round((Number(l.qty) || 0) * (Number(l.price) || 0) * 100), 0);
  const terms = customers.find((c) => c.id === customerId)?.terms;

  const change = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const pickSku = (key: number, skuId: string) => {
    const s = skus.find((x) => x.id === skuId);
    change(key, s ? { skuId, description: s.name, price: (s.priceCents / 100).toFixed(2) } : { skuId: "" });
  };

  return (
    <ActionForm action={saveInvoiceAction} keep className="space-y-6">
      {id && <input type="hidden" name="id" value={id} />}
      <div className="grid gap-4 rounded-[14px] bg-card p-5 shadow-lift sm:grid-cols-3">
        <label className="block sm:col-span-1">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Customer</span>
          <select name="customerId" required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="field">
            <option value="">Pick a customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {terms !== undefined && <span className="mt-1 block text-xs text-ink-3">{terms ? `Net ${terms} days` : "Due on receipt"}</span>}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Invoice date</span>
          <input type="date" name="issuedOn" required defaultValue={initial.issuedOn} className="field num" />
        </label>
        {facilities.length > 1 ? (
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Ships from</span>
            <select name="facilityId" defaultValue={initial.facilityId} className="field">
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <input type="hidden" name="facilityId" value={initial.facilityId} />
        )}
      </div>

      <div className="rounded-[14px] bg-card shadow-lift">
        <div className="hidden grid-cols-[minmax(0,180px)_minmax(0,1fr)_90px_110px_100px_44px] gap-3 border-b border-line px-5 py-2.5 text-xs text-ink-3 md:grid">
          <span>Product</span>
          <span>Description</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Unit price</span>
          <span className="text-right">Amount</span>
          <span />
        </div>
        <ul>
          {lines.map((l, n) => {
            const sku = skus.find((s) => s.id === l.skuId);
            const amount = Math.round((Number(l.qty) || 0) * (Number(l.price) || 0) * 100);
            return (
              <li key={l.key} className="grid grid-cols-2 gap-3 border-t border-line px-5 py-3 first:border-t-0 md:grid-cols-[minmax(0,180px)_minmax(0,1fr)_90px_110px_100px_44px] md:items-start">
                <label className="col-span-2 md:col-span-1">
                  <span className="sr-only">Product for line {n + 1}</span>
                  <select name={`l${n}_sku`} value={l.skuId} onChange={(e) => pickSku(l.key, e.target.value)} className="field">
                    <option value="">Other (not bottles)</option>
                    {skus.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {sku && sku.onHand !== null && <span className="mt-1 block text-xs text-ink-3">{sku.onHand} free to sell</span>}
                </label>
                <label className="col-span-2 md:col-span-1">
                  <span className="sr-only">Description for line {n + 1}</span>
                  <input name={`l${n}_desc`} value={l.description} onChange={(e) => change(l.key, { description: e.target.value })} placeholder="Description" className="field" />
                </label>
                <label>
                  <span className="mb-1 block text-xs text-ink-3 md:sr-only">Qty</span>
                  <input name={`l${n}_qty`} inputMode="decimal" value={l.qty} onChange={(e) => change(l.key, { qty: e.target.value })} className="field num text-right" />
                </label>
                <label>
                  <span className="mb-1 block text-xs text-ink-3 md:sr-only">Unit price</span>
                  <input name={`l${n}_price`} inputMode="decimal" value={l.price} onChange={(e) => change(l.key, { price: e.target.value })} className="field num text-right" />
                </label>
                <span className="num self-center text-right font-medium">{(amount / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })}</span>
                <button
                  type="button"
                  onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls))}
                  className="grid size-11 place-items-center justify-self-end rounded-lg text-ink-3 hover:bg-sunk hover:text-bad"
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
          <button type="button" onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, skuId: "", description: "", qty: "", price: "" }])} className="btn-secondary">
            Add a line
          </button>
          <p className="text-sm">
            <span className="text-ink-3">Total </span>
            <b className="num text-lg">{(total / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })}</b>
          </p>
        </div>
      </div>

      <div className="grid gap-4 rounded-[14px] bg-card p-5 shadow-lift sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Notes on the invoice</span>
          <textarea name="notes" rows={3} defaultValue={initial.notes} className="field" placeholder="Delivery details, a thank-you, payment instructions" />
        </label>
        <label className="flex items-start gap-3 self-start rounded-lg bg-sunk p-3.5">
          <input type="checkbox" name="removeTaxpaid" defaultChecked={initial.removeTaxpaid} className="mt-1 size-4 accent-[var(--color-accent)]" />
          <span className="text-sm">
            <b className="block font-medium">Record the bottles as removed taxpaid when issued</b>
            <span className="text-ink-2">Leave this off if the bottles were already removed, for example through the tasting room.</span>
          </span>
        </label>
      </div>

      <div className="flex justify-end">
        <Submit className="btn-primary min-w-40">{id ? "Save changes" : "Save draft invoice"}</Submit>
      </div>
    </ActionForm>
  );
}
