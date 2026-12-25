"use client";

import { type FormEvent, useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { FormState } from "@/app/app/act";

type Plain = () => Promise<FormState>;

/** A button that runs an action and says how it went. With `auto`, it also runs once when the page opens on old news. */
export function RunButton({ action, children, busy, auto = false, className = "btn-secondary" }: { action: Plain; children: React.ReactNode; busy: string; auto?: boolean; className?: string }) {
  const [state, setState] = useState<FormState>(null);
  const [pending, start] = useTransition();
  const ran = useRef(false);
  const run = () => start(async () => setState(await action()));
  useEffect(() => {
    if (!auto || ran.current) return;
    ran.current = true;
    start(async () => {
      const s = await action();
      // A quiet check that worked needs no message.
      if (s && !s.ok) setState(s);
    });
  }, [auto, action]);
  return (
    <span className="flex flex-col items-start gap-2 sm:items-end">
      <button type="button" onClick={run} disabled={pending} aria-busy={pending} className={className}>
        {pending ? busy : children}
      </button>
      {state && !pending && (
        <span role={state.ok ? "status" : "alert"} className={`max-w-[42ch] text-[13px] ${state.ok ? "text-good" : "text-bad"}`}>
          {state.message}
        </span>
      )}
    </span>
  );
}

type Posting = (prev: FormState, form: FormData) => Promise<FormState>;

/** A form that keeps what was typed when the action says no, and with `clear` empties once it worked. React clears a form after its action, which would put a changed choice back without a word. */
export function KeepForm({ action, children, className, submit, busy = "Saving…", buttonClass = "btn-primary", note, clear = false }: { action: Posting; children: React.ReactNode; className?: string; submit: string; busy?: string; buttonClass?: string; note?: string; clear?: boolean }) {
  const [state, run, pending] = useActionState(action, null);
  const [, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clear && state?.ok) ref.current?.reset();
  }, [clear, state]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (!pending) start(() => run(form));
  };
  return (
    <form ref={ref} action={run} onSubmit={onSubmit} className={className}>
      {children}
      <button type="submit" disabled={pending} aria-busy={pending} className={buttonClass}>
        {pending ? busy : submit}
      </button>
      {note && <p className="col-span-full mt-3 text-[13px] text-ink-3">{note}</p>}
      {state && (
        <p role={state.ok ? "status" : "alert"} className={`col-span-full mt-3 rounded-lg px-3 py-2 text-sm ${state.ok ? "bg-good/10 text-good" : "bg-bad/10 text-bad"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}

type Product = { id: string; name: string; size: string };

/** One Square item: what it takes out of stock. The pour size shows only for a pour. */
export function ItemMatch({ id, name, price, why, value, ml, products }: { id: string; name: string; price: string | null; why: string; value: string; ml: number; products: Product[] }) {
  const [pick, setPick] = useState(value);
  const changed = pick !== value;
  return (
    <li className="grid gap-x-5 gap-y-2 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,370px)] sm:items-center">
      <div className="min-w-0">
        <p className="font-medium break-words">{name}</p>
        <p className="text-xs text-ink-3">
          {price && <span className="num">{price} · </span>}
          {changed ? "Your pick" : why}
        </p>
      </div>
      <div className="flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">What {name} takes out of stock</span>
          <select name={`t_${id}`} value={pick} onChange={(e) => setPick(e.target.value)} className={`field ${pick ? "" : "border-spirit-2/60 bg-spirit/10"}`}>
            <option value="">Not decided</option>
            <optgroup label="A bottle">
              {products.map((p) => (
                <option key={p.id} value={`bottle:${p.id}`}>
                  {p.name}, {p.size}
                </option>
              ))}
            </optgroup>
            <optgroup label="A pour">
              {products.map((p) => (
                <option key={p.id} value={`pour:${p.id}`}>
                  Pour of {p.name}
                </option>
              ))}
            </optgroup>
            <option value="ignore">Ignore it</option>
          </select>
        </label>
        {pick.startsWith("pour:") && (
          <label className="relative w-[92px] shrink-0">
            <span className="sr-only">Pour size of {name} in mL</span>
            <input name={`ml_${id}`} type="number" min="1" step="0.1" required inputMode="decimal" defaultValue={ml} className="field num pr-9" />
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-xs text-ink-3">
              mL
            </span>
          </label>
        )}
      </div>
    </li>
  );
}
