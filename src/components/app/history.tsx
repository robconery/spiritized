import type { LedgerEvent } from "@/core/ledger/model";
import { ACCOUNT_LABELS, label } from "@/core/ledger/model";
import { reverseAction } from "@/app/app/actions";
import { ActionForm, Submit } from "./action-form";
import { pg, time } from "./fields";

/** Ledger entries as a table, each with who and when, and undo where allowed. */
export function History({ events, undone, names, canUndo, compact = false }: { events: LedgerEvent[]; undone: Set<string>; names: Map<string, string>; canUndo: (e: LedgerEvent) => boolean; compact?: boolean }) {
  if (!events.length) return <p className="text-sm text-ink-3">No entries yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="text-xs text-ink-3">
            <th scope="col" className="py-2 pr-3 font-medium">When</th>
            <th scope="col" className="py-2 pr-3 font-medium">Entry</th>
            <th scope="col" className="py-2 pr-3 font-medium">From → to</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">PG</th>
            {!compact && <th scope="col" className="py-2 pr-3 font-medium">By</th>}
            <th scope="col" className="py-2 font-medium"><span className="sr-only">Undo</span></th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => {
            const off = undone.has(e.id);
            const where = [e.fromHolder ? names.get(e.fromHolder) : e.fromAccount && e.fromAccount !== "outside" ? ACCOUNT_LABELS[e.fromAccount] : null, e.toHolder ? names.get(e.toHolder) : e.toAccount && e.toAccount !== "outside" ? ACCOUNT_LABELS[e.toAccount] : null]
              .filter(Boolean)
              .join(" → ");
            return (
              <tr key={e.id} className={`border-t border-line align-top ${off ? "text-ink-4 line-through" : ""}`}>
                <td className="py-2.5 pr-3 whitespace-nowrap text-ink-2">{time(e.happenedAt)}</td>
                <td className="py-2.5 pr-3">
                  <span className="font-medium">{label(e.type)}</span>
                  {e.data?.cut ? <span className="text-ink-3"> · {String(e.data.cut)}</span> : null}
                  {e.units ? <span className="num text-ink-3"> · {Math.abs(e.units)} bottles</span> : null}
                  {e.type === "reading" ? (
                    <span className="num text-ink-3"> · {[e.data?.gravity && `${e.data.gravity} SG`, e.data?.tempF && `${e.data.tempF}°F`, e.data?.ph && `pH ${e.data.ph}`].filter(Boolean).join(" · ")}</span>
                  ) : null}
                  <Readings of={e} />
                  {e.note && <span className="block text-xs text-ink-3">{e.note}</span>}
                  {e.actor === "agent" || e.draftId ? <span className="block text-xs text-accent">Approved from an agent draft</span> : null}
                </td>
                <td className="py-2.5 pr-3 text-ink-2">{where || "–"}</td>
                <td className="num py-2.5 pr-3 text-right">{e.proofGallons ? pg(e.proofGallons) : "–"}</td>
                {!compact && <td className="py-2.5 pr-3 text-ink-2">{e.recordedBy}</td>}
                <td className="py-2.5 text-right">
                  {off ? (
                    <span className="text-xs text-ink-3 no-underline">Undone</span>
                  ) : e.type !== "reversal" && canUndo(e) ? (
                    <ActionForm action={reverseAction}>
                      <input type="hidden" name="eventId" value={e.id} />
                      <Submit className="btn-ghost min-h-9 px-2 text-xs" pendingText="…">Undo</Submit>
                    </ActionForm>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The instrument readings a gauge was corrected from. */
function Readings({ of: e }: { of: LedgerEvent }) {
  const r = e.data?.readings as { gallons: number; hydrometer: number; tempF: number } | undefined;
  if (!r) return null;
  return (
    <span className="num block text-xs text-ink-3">
      Read {r.gallons} gal at {r.hydrometer} proof, {r.tempF}°F. At 60°F: {e.wineGallons} gal at {e.proof} proof.
    </span>
  );
}
