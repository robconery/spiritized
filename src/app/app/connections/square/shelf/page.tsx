import Link from "next/link";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Bottles, Notice } from "@/components/app/connect-ui";
import { Empty, Field, PageHead, day } from "@/components/app/fields";
import { caseGoods, casesHolder } from "@/core/ledger/model";
import { type ShelfMove, movedIn, shelf } from "@/core/square/model/shelf";
import { wire } from "@/wiring";
import { requireMember } from "../../../../lib/company";
import { countShelfAction, moveToShelfAction } from "../../actions";

export const metadata = { title: "Tasting room" };

const DID: Record<ShelfMove["kind"], string> = { sale: "Sold", refund: "Refunded", pour: "Poured", bond_pour: "Poured", opened: "Opened", count: "Counted" };
const ml = (n: number) => `${Math.round(n).toLocaleString("en-US")} mL`;

export default async function Shelf({ searchParams }: { searchParams: Promise<{ sku?: string }> }) {
  const m = await requireMember();
  const { sku: wanted } = await searchParams;
  const app = wire();
  const [events, totals, recent, c] = await Promise.all([app.ledgerReader.forOrg(m.org.id), app.shelfReader.totals(m.org.id), app.shelfReader.recent(m.org.id, 15), app.connectionLookup.forOrg(m.org.id, "square")]);
  const setup = c ? await app.squareSetup.setup(m.org.id, c.externalId) : null;
  const fromBond = setup?.mode === "bond" && Boolean(setup.confirmedAt);
  const lines = shelf(events, totals, m.plant.skus).sort((a, b) => b.shortMl - a.shortMl || a.sku.name.localeCompare(b.sku.name));
  const places = new Map(m.plant.facilities.map((f) => [f.id, f.name]));
  const rooms = m.plant.facilities.filter((f) => f.kind === "tasting_room");
  const homes = rooms.length ? rooms : m.plant.facilities.filter((f) => f.kind === "dsp");
  const sources = m.plant.facilities.filter((f) => f.kind !== "tasting_room");
  const from = sources.find((f) => f.id === m.facility?.id) ?? sources[0];
  const bond = caseGoods(events);
  const ins = movedIn(events);
  const total = lines.reduce((s, l) => s + l.bottles, 0);
  const canLog = m.can("log");
  const today = app.now().toISOString().slice(0, 10);
  // The size only matters when two products share a name.
  const label = (s: (typeof m.plant.skus)[number]) => (m.plant.skus.filter((x) => x.name === s.name).length > 1 ? `${s.name} ${s.sizeMl} mL` : s.name);
  const skuName = new Map(m.plant.skus.map((s) => [s.id, s.name]));

  return (
    <div>
      <PageHead title="Tasting room" sub={fromBond ? "Bottles here sell straight from bond. This page shows what's open behind the bar." : total ? `${total} sealed bottle${total === 1 ? "" : "s"} on the shelf, tax already paid.` : "Bottles whose tax is paid, waiting to be sold or poured."}>
        {canLog && lines.length > 0 && !fromBond && (
          <a href="#move" className="btn-primary">
            Move bottles here
          </a>
        )}
      </PageHead>

      {lines.some((l) => l.shortMl > 0) && !fromBond && (
        <Notice tone="warn" title="More was sold than was moved here">
          Those bottles may have left bond without their taxpaid removal. If so, record the move below, dated the day they left. If the shelf was just miscounted, count it instead.
        </Notice>
      )}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <section aria-label="On the shelf" className="card overflow-hidden">
            {lines.length ? (
              <ul>
                {lines.map((l) => (
                  <li key={`${l.facilityId}${l.sku.id}`} className="border-t border-line first:border-t-0">
                    <details className="group">
                      <summary className={`grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 px-5 py-4 transition-colors hover:bg-sunk/40 sm:px-6 [&::-webkit-details-marker]:hidden ${canLog ? "" : "pointer-events-none"}`}>
                        <span className="min-w-0">
                          <span className="block font-serif text-[19px] leading-snug font-semibold tracking-[-0.01em]">{l.sku.name}</span>
                          <span className="text-xs text-ink-3">
                            <span className="num">{l.sku.sizeMl}</span> mL{homes.length > 1 && ` · ${places.get(l.facilityId) ?? ""}`}
                          </span>
                        </span>
                        <span className="text-right">
                          {l.shortMl > 0 ? (
                            <span className="text-sm font-semibold text-warn">
                              {l.shortMl >= l.sku.sizeMl ? `${Math.ceil(l.shortMl / l.sku.sizeMl)} bottle${Math.ceil(l.shortMl / l.sku.sizeMl) === 1 ? "" : "s"} short` : `${ml(l.shortMl)} short`}
                            </span>
                          ) : (
                            <>
                              <span className="num block text-[28px] leading-none font-semibold tracking-[-0.03em]">{l.bottles}</span>
                              <span className="num mt-1 block text-xs text-ink-3">{l.openMl > 0 ? `+ ${ml(l.openMl)} open` : l.bottles === 1 ? "bottle" : "bottles"}</span>
                            </>
                          )}
                        </span>
                        <span className="col-span-2 flex items-end justify-between gap-3">
                          <Bottles sealed={l.bottles} open={l.openMl} size={l.sku.sizeMl} />
                          {canLog && <span className="shrink-0 text-[13px] font-medium text-accent">Count it</span>}
                        </span>
                      </summary>
                      {canLog && (
                        <ActionForm action={countShelfAction} keep className="grid gap-3 border-t border-line bg-sunk/45 px-5 py-4 sm:grid-cols-[1fr_1fr_1.4fr_auto] sm:items-end sm:px-6">
                          <input type="hidden" name="facilityId" value={l.facilityId} />
                          <input type="hidden" name="skuId" value={l.sku.id} />
                          <Field label="Sealed bottles">
                            <input name="bottles" type="number" min="0" step="1" required inputMode="numeric" defaultValue={l.bottles} className="field num" />
                          </Field>
                          <Field label="Left in the open one, mL">
                            <input name="openMl" type="number" min="0" max={l.sku.sizeMl} step="1" inputMode="numeric" defaultValue={Math.round(l.openMl)} className="field num" />
                          </Field>
                          <Field label="Why it differs">
                            <input name="note" placeholder="Broken, comped, miscounted" className="field" />
                          </Field>
                          <Submit className="btn-secondary">Save count</Submit>
                        </ActionForm>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-5 sm:p-6">
                <Empty art="bottle" title={m.plant.skus.length ? "Nothing on the shelf yet" : "Add your products first"}>
                  {fromBond ? "Open bottles show here once Square sells a pour." : m.plant.skus.length ? "Move bottles out of bond and they show up here. Already have some there with their removal recorded? Count them instead, so the tax isn't paid twice." : "Products are what gets bottled, moved and sold. An owner adds them in Setup."}
                </Empty>
              </div>
            )}
          </section>

          {(recent.length > 0 || ins.size > 0) && (
            <section aria-labelledby="recent-h">
              <h2 id="recent-h" className="lbl px-1">
                Lately
              </h2>
              {recent.length ? (
                <ul className="mt-2 text-sm">
                  {recent.map((r) => (
                    <li key={r.id} className="flex items-baseline gap-4 border-t border-line px-1 py-2.5 first:border-t-0">
                      <span className="num w-14 shrink-0 text-ink-3">{day(`${r.happenedOn}T22:00:00Z`)}</span>
                      <span className="min-w-0 flex-1 text-ink-2">
                        {DID[r.kind]} {skuName.get(r.skuId) ?? ""}
                        {r.kind === "count" && ` by ${r.recordedBy}`}
                        {r.kind === "count" && r.note && `: ${r.note}`}
                      </span>
                      <span className="num shrink-0">{[r.units ? `${r.units > 0 ? "+" : ""}${r.units}` : "", r.ml ? `${r.ml > 0 ? "+" : ""}${ml(r.ml)}` : ""].filter(Boolean).join(", ")}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 px-1 text-sm text-ink-3">No sales, pours or counts yet.</p>
              )}
            </section>
          )}
        </div>

        <aside id="move" className="scroll-mt-24 space-y-4">
          {fromBond ? (
            <section className="card p-5 text-sm leading-relaxed text-ink-2">
              <h2 className="font-serif text-lg font-semibold text-ink">No moves needed</h2>
              <p className="mt-2">Square sales go to the Reconciler, which drafts the taxpaid removal in your inbox. Moving bottles here as well would pay the tax twice.</p>
              {m.can("setup") && (
                <Link href="/app/connections/square" className="btn-secondary mt-4">
                  Change how you sell
                </Link>
              )}
            </section>
          ) : canLog && from && homes.length > 0 && m.plant.skus.length > 0 ? (
            <section aria-labelledby="move-h" className="card p-5">
              <h2 id="move-h" className="font-serif text-lg font-semibold">
                Move to tasting room
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-ink-3">This records the taxpaid removal from bond, so it counts toward the month&apos;s excise.</p>
              <ActionForm key={app.ids()} action={moveToShelfAction} keep className="mt-4 space-y-3">
                <input type="hidden" name="id" value={app.ids()} />
                <Field label="Product">
                  <select name="skuId" defaultValue={wanted} className="field">
                    {m.plant.skus.map((s) => (
                      <option key={s.id} value={s.id}>
                        {label(s)}, {bond.get(casesHolder(from.id, s.id)) ?? 0} in bond
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Bottles">
                    <input name="units" type="number" min="1" step="1" required inputMode="numeric" className="field num" />
                  </Field>
                  <Field label="Day it left" hint="Blank means today">
                    <input name="at" type="date" max={today} className="field num" />
                  </Field>
                </div>
                {sources.length > 1 ? (
                  <Field label="From">
                    <select name="from" defaultValue={from.id} className="field">
                      {sources.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <input type="hidden" name="from" value={from.id} />
                )}
                {homes.length > 1 ? (
                  <Field label="To">
                    <select name="to" className="field">
                      {homes.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <input type="hidden" name="to" value={homes[0].id} />
                )}
                <Submit className="btn-primary w-full" pendingText="Moving…">
                  Move bottles
                </Submit>
              </ActionForm>
            </section>
          ) : null}
          {canLog && !fromBond && homes.length > 0 && m.plant.skus.length > 0 && (
            <details className="card px-5">
              <summary className="flex min-h-13 cursor-pointer list-none items-center text-sm font-medium [&::-webkit-details-marker]:hidden">Count bottles already here</summary>
              <p className="text-[13px] leading-relaxed text-ink-3">For bottles whose taxpaid removal is already recorded. This sets the shelf and adds no tax.</p>
              <ActionForm action={countShelfAction} className="mt-3 space-y-3 pb-5">
                {homes.length > 1 ? (
                  <Field label="Where">
                    <select name="facilityId" className="field">
                      {homes.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <input type="hidden" name="facilityId" value={homes[0].id} />
                )}
                <Field label="Product">
                  <select name="skuId" className="field">
                    {m.plant.skus.map((s) => (
                      <option key={s.id} value={s.id}>
                        {label(s)}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Sealed bottles">
                    <input name="bottles" type="number" min="0" step="1" required inputMode="numeric" className="field num" />
                  </Field>
                  <Field label="Open one, mL left">
                    <input name="openMl" type="number" min="0" step="1" inputMode="numeric" className="field num" />
                  </Field>
                </div>
                <input type="hidden" name="note" value="Starting count" />
                <Submit className="btn-secondary w-full">Save count</Submit>
              </ActionForm>
            </details>
          )}
          {canLog && !fromBond && lines.length > 0 && <p className="px-1 text-xs leading-relaxed text-ink-3">Moved the wrong number? Undo the move on the Ledger and both the shelf and the excise go back.</p>}
        </aside>
      </div>
    </div>
  );
}
