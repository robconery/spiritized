"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/app/act";
import type { DraftView } from "@/core/agents/model";
import { ActionForm, Submit } from "./action-form";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

const AGENT_TONE: Record<string, string> = { reconciler: "Reconciler", capture: "Capture", warehouse: "Warehouse", close: "Close" };
const AGENT_GLYPH: Record<string, string> = {
  reconciler: "M7 7h10M7 12h10M7 17h6M17 15l2 2 3-3",
  capture: "M6 3h9l3 3v15H6zM9 10h6M9 14h6",
  warehouse: "M8 3h8c1.4 3 1.4 15 0 18H8C6.6 18 6.6 6 8 3zM7 8h10M7 16h10",
  close: "M5 12l4 4 10-10",
};

/** Lands on the card the moment Approve is pressed, so the decision feels done before the server answers. */
function ApprovedStamp() {
  const { pending } = useFormStatus();
  if (!pending) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-card/55 backdrop-blur-[1px]">
      <span className="stamp stamp-land border-good bg-card/80 text-base text-good">Approved</span>
    </span>
  );
}

/** One agent draft: what it found, the rows it used, what it proposes, and approve, edit or reject. */
export function DraftCard({
  id,
  agent,
  view,
  facility,
  edited,
  canApprove,
  approve,
  reject,
  edit,
}: {
  id: string;
  agent: string;
  view: DraftView;
  facility: string | null;
  edited: string | null;
  canApprove: boolean;
  approve: Action;
  reject: Action;
  edit: Action;
}) {
  const [open, setOpen] = useState(view.flagged);
  const [editing, setEditing] = useState(false);
  const max = view.chart ? Math.max(...view.chart.map((c) => c.value), 0.01) : 1;
  return (
    <article className={`card relative overflow-hidden transition-shadow duration-300 hover:shadow-lift-hi ${view.flagged ? "shadow-[0_0_0_1.5px_rgba(201,124,24,0.45),0_4px_14px_-4px_rgba(201,124,24,0.22)]" : ""}`} aria-labelledby={`t-${id}`}>
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-char py-0.5 pr-2.5 pl-1 text-[12px] font-medium text-paper">
            <span aria-hidden className="grid size-5 place-items-center rounded-full bg-white/10">
              <svg viewBox="0 0 24 24" className="size-3 text-spirit" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d={AGENT_GLYPH[agent]} />
              </svg>
            </span>
            {AGENT_TONE[agent]}
          </span>
          {facility && <span className="text-ink-3">· {facility}</span>}
          {view.flagged && <span className="rounded-full bg-spirit/20 px-2 py-0.5 font-semibold text-warn">Flagged</span>}
          {edited && <span className="rounded-full bg-sunk-2 px-2 py-0.5 font-medium text-ink-2">Edited by {edited}</span>}
        </div>
        <h3 id={`t-${id}`} className="mt-3 font-serif text-[21px] leading-[1.25] font-semibold tracking-[-0.015em]">
          {view.title}
        </h3>
        <p className="mt-1.5 text-sm text-ink-2">{view.summary}</p>
        <p className="mt-2 text-xs text-ink-3">Source: {view.source}</p>

        {view.chart && view.chart.length > 1 && (
          <figure className="mt-4" aria-label={`Comparison, ${view.chartUnit}`}>
            <div className="flex h-28 items-end gap-2">
              {view.chart.map((c, n) => (
                <div key={`${c.label}-${n}`} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span className={`num text-[11px] ${c.hot ? "font-semibold text-ink" : "text-ink-3"}`}>{c.value.toFixed(1)}</span>
                  <div
                    className={`w-full origin-bottom animate-[pour_0.9s_var(--ease-out-soft)_both] rounded-t-[6px] rounded-b-[2px] ${c.hot ? "bg-spirit shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]" : "bg-sunk-2"}`}
                    style={{ height: `${Math.max(4, (c.value / max) * 80)}px`, animationDelay: `${n * 40}ms` }}
                  />
                  <span className="num w-full truncate text-center text-[10px] text-ink-3">{c.label}</span>
                </div>
              ))}
            </div>
            <figcaption className="sr-only">{view.chartUnit} for this barrel and barrels like it</figcaption>
          </figure>
        )}

        {view.rows.length > 0 && (
          <div className="mt-4">
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="group inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-accent hover:text-accent-2">
              <svg aria-hidden viewBox="0 0 24 24" className={`size-4 transition-transform duration-200 ${open ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M9 6l6 6-6 6" />
              </svg>
              {open ? "Hide" : "Show"} rows used ({view.rows.length})
            </button>
            {open && (
              <div className="rise mt-2 overflow-x-auto rounded-xl bg-sunk/70">
                <table className="w-full min-w-[420px] text-left text-[13px]">
                  <thead>
                    <tr className="text-ink-3">
                      {view.rowsHead.map((h) => (
                        <th key={h} scope="col" className="px-3 py-2 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {view.rows.map((r, n) => (
                      <tr key={n} className={`border-t border-line ${r.hot ? "bg-spirit/15 font-medium" : ""}`}>
                        {r.cells.map((c, k) => (
                          <td key={k} className={`px-3 py-2 ${k > 0 ? "num" : ""}`}>
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-line bg-sunk/45 p-5 sm:px-6">
        <p className="lbl">Proposed</p>
        <ul className="mt-2 space-y-1 text-sm">
          {view.proposal.map((p) => (
            <li key={p} className="flex gap-2">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
              {p}
            </li>
          ))}
        </ul>

        {editing && view.fields.length > 0 && (
          <ActionForm action={edit} keep onDone={() => setEditing(false)} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="draftId" value={id} />
            {view.fields.map((f) => (
              <label key={f.key} className="block">
                <span className="mb-1 block text-[13px] font-medium text-ink-2">
                  {f.label} <span className="text-ink-3">({f.unit})</span>
                </span>
                <input name={`f_${f.key}`} type="number" step={f.step} min={f.min} max={f.max} defaultValue={f.value} className="field num" />
              </label>
            ))}
            <div className="flex gap-2 sm:col-span-2">
              <Submit className="btn-secondary">Save changes</Submit>
              <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </div>
          </ActionForm>
        )}

        {canApprove ? (
          <div className="mt-4 flex flex-wrap items-start gap-2">
            <ActionForm action={approve}>
              <input type="hidden" name="draftId" value={id} />
              <ApprovedStamp />
              <Submit pendingText="Posting…">{view.approveLabel}</Submit>
            </ActionForm>
            {view.fields.length > 0 && !editing && (
              <button type="button" className="btn-secondary" onClick={() => setEditing(true)}>
                Edit
              </button>
            )}
            <ActionForm action={reject}>
              <input type="hidden" name="draftId" value={id} />
              <Submit className="btn-ghost" pendingText="…">
                {view.rejectLabel}
              </Submit>
            </ActionForm>
          </div>
        ) : (
          <p className="mt-4 text-sm text-ink-3">The back office or an owner approves this.</p>
        )}
      </div>
    </article>
  );
}
