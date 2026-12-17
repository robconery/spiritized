"use client";

import { useState } from "react";
import type { FormState } from "@/app/app/act";
import type { DraftView } from "@/core/agents/model";
import { ActionForm, Submit } from "./action-form";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

const AGENT_TONE: Record<string, string> = { reconciler: "Reconciler", capture: "Capture", warehouse: "Warehouse", close: "Close" };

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
    <article className={`card overflow-hidden ${view.flagged ? "ring-1 ring-warn/30" : ""}`} aria-labelledby={`t-${id}`}>
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="lbl text-ink-2">{AGENT_TONE[agent]}</span>
          {facility && <span className="text-ink-3">· {facility}</span>}
          {view.flagged && <span className="rounded-full bg-warn/15 px-2 py-0.5 font-semibold text-warn">Flagged</span>}
          {edited && <span className="rounded-full bg-sunk-2 px-2 py-0.5 font-medium text-ink-2">Edited by {edited}</span>}
        </div>
        <h3 id={`t-${id}`} className="mt-2 font-serif text-[19px] leading-snug font-semibold tracking-[-0.01em]">
          {view.title}
        </h3>
        <p className="mt-1.5 text-sm text-ink-2">{view.summary}</p>
        <p className="mt-2 text-xs text-ink-3">Source: {view.source}</p>

        {view.chart && view.chart.length > 1 && (
          <figure className="mt-4" aria-label={`Comparison, ${view.chartUnit}`}>
            <div className="flex h-28 items-end gap-2">
              {view.chart.map((c, n) => (
                <div key={`${c.label}-${n}`} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span className={`num text-[11px] ${c.hot ? "font-semibold text-warn" : "text-ink-3"}`}>{c.value.toFixed(1)}</span>
                  <div className={`w-full rounded-t-[4px] ${c.hot ? "bg-warn" : "bg-sunk-2"}`} style={{ height: `${Math.max(4, (c.value / max) * 80)}px` }} />
                  <span className="num w-full truncate text-center text-[10px] text-ink-3">{c.label}</span>
                </div>
              ))}
            </div>
            <figcaption className="sr-only">{view.chartUnit} for this barrel and barrels like it</figcaption>
          </figure>
        )}

        {view.rows.length > 0 && (
          <div className="mt-4">
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-sm font-medium text-accent hover:text-accent-2">
              {open ? "Hide" : "Show"} rows used ({view.rows.length})
            </button>
            {open && (
              <div className="mt-2 overflow-x-auto rounded-lg bg-sunk/70">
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
                      <tr key={n} className={`border-t border-line ${r.hot ? "bg-warn/10 font-medium" : ""}`}>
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

      <div className="border-t border-line bg-sunk/60 p-5 sm:px-6">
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
