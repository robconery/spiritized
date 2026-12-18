import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Field, dayYear, pg } from "@/components/app/fields";
import { History } from "@/components/app/history";
import { holderNames } from "@/core/agents/model";
import { historyOf } from "@/core/floor/model";
import { ageLabel, barrelStates, reversedIds } from "@/core/ledger/model";
import { requireMember } from "../../../lib/company";
import { loadCompany } from "../../../lib/load";
import { moveBarrelAction } from "../../actions";
import { StageStrip } from "@/components/app/stage-art";

export const metadata = { title: "Barrel" };

/** What a barrel QR label opens: its head, what is in it and its history. */
export default async function BarrelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMember();
  const barrel = m.plant.barrels.find((b) => b.id === id);
  if (!barrel) notFound();
  const i = await loadCompany(m);
  const [b] = barrelStates([barrel], i.events, i.now);
  const history = historyOf(id, i.events);
  const loss = b.entryProofGallons ? ((b.entryProofGallons - b.proofGallons) / b.entryProofGallons) * 100 : 0;
  return (
    <div>
      <Link href="/app/barrels" className="text-sm text-accent hover:text-accent-2">
        ← Barrels
      </Link>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="relative mx-auto aspect-square w-full max-w-[280px] rounded-full bg-[radial-gradient(circle_at_50%_45%,#8a5a34_0%,#6e4426_55%,#4a2c17_100%)] p-6 text-paper shadow-lift-hi">
          <div className="absolute inset-3 rounded-full ring-4 ring-black/25" />
          <div className="relative grid h-full place-items-center text-center">
            <div>
              <p className="text-xs tracking-[0.2em] uppercase opacity-80">{b.spirit ?? "Empty"}</p>
              <p className="num mt-2 text-[34px] leading-none font-bold tracking-[-0.02em]">{b.number}</p>
              {b.filledAt && <p className="mt-2 text-sm opacity-85">Filled {dayYear(b.filledAt)}</p>}
              {b.entryProof && <p className="num text-sm opacity-85">Entry {b.entryProof.toFixed(1)}°</p>}
            </div>
          </div>
        </div>
        <div>
          <p className="lbl">{b.status === "aging" ? `Aging ${ageLabel(b.ageDays)}` : "Empty"}</p>
          <h1 className="mt-1 font-serif text-[32px] font-semibold tracking-[-0.018em]">Barrel {b.number}</h1>
          <dl className="card mt-4 grid gap-5 p-5 sm:grid-cols-4">
            {[
              ["Proof gallons", b.proofGallons ? pg(b.proofGallons) : "–"],
              ["Wine gallons", b.wineGallons ? pg(b.wineGallons) : "–"],
              ["Proof", b.proof ? b.proof.toFixed(1) : "–"],
              ["Lost since fill", b.entryProofGallons ? `${loss.toFixed(1)}%` : "–"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="lbl">{k}</dt>
                <dd className="num mt-1 text-2xl font-semibold tracking-[-0.03em]">{v}</dd>
              </div>
            ))}
          </dl>
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-ink-3">Size</dt>
              <dd>{b.sizeGal} gal</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-ink-3">Cooperage</dt>
              <dd>{b.cooperage ?? "–"}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-ink-3">Char</dt>
              <dd>{b.charLevel ?? "–"}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-ink-3">Last gauged</dt>
              <dd>{b.lastGaugedAt ? dayYear(b.lastGaugedAt) : "Never"}</dd>
            </div>
          </dl>
          <div className="mt-5 flex flex-wrap items-end gap-3">
            {b.status === "aging" ? (
              <>
                <Link href="/app/floor#regauge" className="btn-secondary">
                  Regauge
                </Link>
                <Link href="/app/floor#dump" className="btn-secondary">
                  Dump
                </Link>
              </>
            ) : (
              <Link href="/app/floor#fill" className="btn-secondary">
                Fill
              </Link>
            )}
            <ActionForm action={moveBarrelAction} keep className="flex items-end gap-2">
              <input type="hidden" name="barrelId" value={b.id} />
              <Field label="Rack">
                <input name="rack" defaultValue={b.rack ?? ""} className="field w-36" />
              </Field>
              <Submit className="btn-ghost">Move</Submit>
            </ActionForm>
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <StageStrip current="barrel" />
          </div>
        </div>
      </div>
      <section className="mt-10" aria-labelledby="h">
        <h2 id="h" className="font-serif text-xl font-semibold">
          History
        </h2>
        <div className="card mt-3 p-4 sm:p-5">
          <History events={history} undone={reversedIds(i.events)} names={holderNames(m.plant)} canUndo={(e) => m.can("approve") || e.recordedBy === m.who.name} />
        </div>
      </section>
    </div>
  );
}
