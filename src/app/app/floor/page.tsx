import Link from "next/link";
import { ActionForm, Submit } from "@/components/app/action-form";
import { day, pg, time } from "@/components/app/fields";
import { DarkField, Task, darkField } from "@/components/app/floor-ui";
import { FloorStatus, WaitingEntries } from "@/components/app/outbox/floor-status";
import { Unless, WaitingMashes } from "@/components/app/outbox/held";
import { LogButton, OutboxForm, WhenField } from "@/components/app/outbox/outbox-form";
import { StageArt, VESSEL_ART } from "@/components/app/stage-art";
import { vesselStatuses, type VesselStatus } from "@/core/floor/model";
import { ageLabel, barrelStates, caseGoods, casesHolder, label, reversedIds } from "@/core/ledger/model";
import { VESSEL_KINDS } from "@/core/plant/model";
import { MATERIALS } from "@/core/reports/model";
import { requireMember } from "../../lib/company";
import { loadCompany } from "../../lib/load";
import { reverseAction } from "../actions";
import { SpokenReading } from "./spoken-reading";

export const metadata = { title: "Floor" };

export default async function Floor() {
  const m = await requireMember();
  const i = await loadCompany(m);
  const f = m.facility;
  if (!f) return <p>Add a facility under Setup first.</p>;
  const vessels = vesselStatuses(m.plant.vessels.filter((v) => v.facilityId === f.id), m.plant.batches, i.events, i.now);
  const barrels = barrelStates(m.plant.barrels.filter((b) => b.facilityId === f.id), i.events, i.now);
  const aging = barrels.filter((b) => b.status === "aging").sort((a, b) => a.number.localeCompare(b.number));
  const empty = barrels.filter((b) => b.status === "empty");
  const fermenters = vessels.filter((v) => v.kind === "fermenter");
  const spirits = vessels.filter((v) => v.kind === "receiver" || v.kind === "feints" || v.kind === "still");
  const tanks = vessels.filter((v) => v.kind === "proofing");
  const receivers = vessels.filter((v) => v.kind === "receiver" || v.kind === "feints");
  const activeBatches = fermenters.flatMap((v) => (v.batch ? [v.batch] : []));
  const cases = caseGoods(i.events);
  const undone = reversedIds(i.events);
  const mine = i.events
    .filter((e) => e.facilityId === f.id && e.recordedBy === m.who.name && e.type !== "reversal")
    .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())
    .slice(0, 6);
  const today = i.now.toISOString().slice(0, 10);
  const totalAgingPg = aging.reduce((s, b) => s + b.proofGallons, 0);
  const dueGauge = aging.filter((b) => !b.lastGaugedAt || i.now.getTime() - b.lastGaugedAt.getTime() > 180 * 86_400_000).length;
  const hidden = <input type="hidden" name="facilityId" value={f.id} />;
  const when = <WhenField today={today} />;
  const owner = { userId: m.user.id, orgId: m.org.id };

  return (
    <div className="-mx-4 -my-6 min-h-[calc(100dvh-3.5rem)] bg-char px-4 py-6 text-paper shadow-[0_30px_60px_-30px_rgba(27,20,16,0.6)] sm:-mx-6 sm:px-6 lg:mx-0 lg:my-0 lg:rounded-[24px] lg:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="lbl text-paper/50">Floor · {f.name}</p>
          <h1 className="mt-1 font-serif text-[36px] leading-tight font-semibold">What&apos;s where</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {m.plant.facilities.some((x) => x.kind === "tasting_room") && (
          <Link href="/app/connections/square/shelf" className="btn min-h-12 bg-white/10 px-5 text-paper hover:bg-white/15">
            Tasting room
          </Link>
        )}
        <form action="/app/barrels" className="flex gap-2">
          <label htmlFor="find" className="sr-only">
            Find a barrel
          </label>
          <input id="find" name="q" placeholder="Barrel number" className={`${darkField} w-40`} />
          <button className="btn min-h-12 bg-white/10 px-5 text-paper hover:bg-white/15">Find</button>
        </form>
        </div>
      </div>
      <FloorStatus userId={m.user.id} orgId={m.org.id} renderedAt={i.now.toISOString()} />

      <section aria-labelledby="ferm" className="mt-6">
        <h2 id="ferm" className="lbl text-paper/50">
          Fermenters
        </h2>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {fermenters.map((v) => (
            <VesselTile key={v.id} v={v} />
          ))}
        </div>
      </section>

      <section aria-labelledby="spirit" className="mt-6">
        <h2 id="spirit" className="lbl text-paper/50">
          Stills, receivers and tanks
        </h2>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[...spirits, ...tanks].map((v) => (
            <VesselTile key={v.id} v={v} />
          ))}
          <Link
            href="/app/barrels"
            className="@container relative min-h-32 overflow-hidden rounded-[18px] bg-[#3b2a1c] sm:min-h-36 p-4 ring-1 ring-spirit/25 transition-[transform,box-shadow] duration-300 ease-[var(--ease-out-soft)] hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-16px_rgba(0,0,0,0.7)]"
          >
            <StageArt art="barrel" size={84} ground="char" className="absolute right-2.5 bottom-2 @max-[300px]:hidden" />
            <p className="relative text-sm font-semibold">Rickhouse</p>
            <p className="num relative mt-2 text-[28px] leading-tight font-semibold tracking-[-0.035em] text-spirit">{pg(totalAgingPg, 1)}</p>
            <p className="relative pr-[88px] text-sm text-paper/60 @max-[300px]:pr-0">
              PG in {aging.length} barrels · {empty.length} empty
            </p>
            {dueGauge > 0 && <p className="relative mt-2 pr-[88px] text-xs text-[#e9b45c] @max-[300px]:pr-0">{dueGauge} not gauged in six months</p>}
          </Link>
        </div>
      </section>

      <section aria-labelledby="log" className="mt-8">
        <h2 id="log" className="font-serif text-xl font-semibold">
          Log work
        </h2>
        <p className="mt-1 text-sm text-paper/60">It saves on this phone as you type, and sends when there is a connection. You can undo your own entries below.</p>
        <div className="mt-4 grid items-start gap-3 xl:grid-cols-2">
          <Task id="reading" art="fermenter" title="Log a reading" sub="Gravity, temperature, pH. Type it or say it.">
            <OutboxForm kind="reading" sent="Reading logged." owner={owner} className="grid gap-3 sm:grid-cols-2">
              {hidden}
              <SpokenReading fermenters={fermenters.map((v) => ({ id: v.id, name: v.name }))} fieldClass={darkField} />
              <div className="sm:col-span-2">
                <LogButton>Save reading</LogButton>
              </div>
            </OutboxForm>
          </Task>

          <Task id="mash" art="mash-tun" title="Start a mash" sub="A new batch in a fermenter">
            <OutboxForm kind="mash" sent="Mash started." owner={owner} className="grid gap-3 sm:grid-cols-2">
              {hidden}
              <DarkField label="Fermenter">
                <select name="vesselId" required className={darkField}>
                  {fermenters.map((v) => (
                    <Unless key={v.id} by="busy" id={v.id}>
                      <option value={v.id} disabled={Boolean(v.batch)}>
                        {v.name}
                        {v.batch ? ` (busy: ${v.batch.code})` : ""}
                      </option>
                    </Unless>
                  ))}
                </select>
              </DarkField>
              <DarkField label="Making">
                <input name="spirit" required list="spirits" placeholder="Bourbon whiskey" className={darkField} />
              </DarkField>
              <DarkField label="Gallons">
                <input name="gallons" type="number" step="1" min="1" required inputMode="numeric" className={`${darkField} num`} />
              </DarkField>
              <DarkField label="Starting gravity">
                <input name="gravity" type="number" step="0.001" min="0.95" max="1.2" inputMode="decimal" placeholder="1.072" className={`${darkField} num`} />
              </DarkField>
              <DarkField label="Mash bill or recipe">
                <input name="recipe" placeholder="70% corn, 20% rye, 10% malted barley" className={darkField} />
              </DarkField>
              {when}
              <details className="rounded-lg bg-black/20 p-3 sm:col-span-2">
                <summary className="min-h-6 cursor-pointer text-sm font-medium text-paper/75">What went in, for 5110.40 (grain in pounds, molasses in gallons)</summary>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {Object.entries(MATERIALS).map(([key, x]) => (
                    <DarkField key={key} label={`${x.label} (${x.unit})`}>
                      <input name={`mat_${key}`} type="number" step="any" min="0" inputMode="decimal" className={`${darkField} num`} />
                    </DarkField>
                  ))}
                </div>
              </details>
              <div className="sm:col-span-2">
                <LogButton>Start the mash</LogButton>
              </div>
            </OutboxForm>
          </Task>

          <Task id="still" art="still" title="Record a still run" sub="Heads, hearts and tails with proof gallons">
            <OutboxForm kind="still" sent="Still run recorded." owner={owner} className="grid gap-3">
              {hidden}
              <div className="grid gap-3 sm:grid-cols-2">
                <DarkField label="Batch charged">
                  <select name="batchId" className={darkField}>
                    {activeBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.spirit} ({b.days} days)
                      </option>
                    ))}
                    <WaitingMashes />
                    <option value="">No batch (spirit run)</option>
                  </select>
                </DarkField>
                <DarkField label="Still">
                  <select name="stillId" className={darkField}>
                    {vessels
                      .filter((v) => v.kind === "still")
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                  </select>
                </DarkField>
              </div>
              {(["heads", "hearts", "tails"] as const).map((cut) => (
                <fieldset key={cut} className="grid grid-cols-3 gap-2 rounded-lg bg-black/20 p-3 sm:grid-cols-[1fr_1fr_1fr_1.6fr]">
                  <legend className="sr-only">{cut}</legend>
                  <p className="col-span-full text-sm font-semibold capitalize">{cut}</p>
                  <DarkField label="Wine gal">
                    <input name={`${cut}_wg`} type="number" step="0.1" min="0" inputMode="decimal" className={`${darkField} num`} />
                  </DarkField>
                  <DarkField label="Proof">
                    <input name={`${cut}_proof`} type="number" step="0.1" min="0" max="200" inputMode="decimal" className={`${darkField} num`} />
                  </DarkField>
                  <DarkField label="Temp °F">
                    <input name={`${cut}_temp`} type="number" step="0.5" min="1" max="100" inputMode="decimal" className={`${darkField} num`} />
                  </DarkField>
                  <div className="max-sm:col-span-full">
                  <DarkField label="Into">
                    <select name={`${cut}_to`} defaultValue={receivers.find((r) => (cut === "hearts" ? r.kind === "receiver" : r.kind === "feints"))?.id} className={darkField}>
                      {receivers.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </DarkField>
                  </div>
                </fieldset>
              ))}
              <p className="text-xs text-paper/50">Type the proof and temperature you read. Proofline corrects both proof and volume to 60°F with the TTB tables. Leave the temperature empty if your numbers are already corrected.</p>
              {when}
              <div>
                <LogButton>Post the run</LogButton>
              </div>
            </OutboxForm>
          </Task>

          <Task id="fill" art="barrel" title="Fill barrels" sub="Production to storage">
            <OutboxForm kind="fill" sent="Barrels filled." owner={owner} className="grid gap-3 sm:grid-cols-2">
              {hidden}
              <DarkField label="From">
                <select name="fromVesselId" className={darkField}>
                  {receivers
                    .filter((r) => r.proofGallons > 0)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · {pg(r.proofGallons, 1)} PG
                      </option>
                    ))}
                </select>
              </DarkField>
              <DarkField label="Spirit">
                <input name="spirit" required list="spirits" defaultValue="Bourbon whiskey" className={darkField} />
              </DarkField>
              <DarkField label="Wine gallons in each">
                <input name="wg" type="number" step="0.1" min="1" required inputMode="decimal" defaultValue="52" className={`${darkField} num`} />
              </DarkField>
              <DarkField label="Entry proof">
                <input name="proof" type="number" step="0.1" min="1" max="200" required inputMode="decimal" defaultValue="125" className={`${darkField} num`} />
              </DarkField>
              <TempField />
              <DarkField label="The barrels are" hint="5110.40 reports whisky by new and used cooperage.">
                <select name="cooperage" className={darkField}>
                  <option value="">New, unless they held spirits here before</option>
                  <option value="new">New</option>
                  <option value="used">Used</option>
                </select>
              </DarkField>
              <fieldset className="sm:col-span-2">
                <legend className="mb-1.5 text-sm font-medium text-paper/75">Empty barrels</legend>
                <div className="grid max-h-52 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg bg-black/20 p-2 sm:grid-cols-4">
                  {empty.map((b) => (
                    <Unless key={b.id} by="filled" id={b.id}>
                      <label className="flex min-h-12 items-center gap-2 rounded-md px-2 hover:bg-white/5">
                        <input type="checkbox" name="barrelId" value={b.id} className="size-5 accent-[#a8481f]" />
                        <span className="num text-sm">{b.number}</span>
                        <span className="text-xs text-paper/60">{b.sizeGal}g</span>
                      </label>
                    </Unless>
                  ))}
                  {!empty.length && <p className="col-span-full p-2 text-sm text-paper/60">No empty barrels. Add some under Barrels.</p>}
                </div>
              </fieldset>
              {when}
              <div className="sm:col-span-2">
                <LogButton>Fill</LogButton>
              </div>
            </OutboxForm>
          </Task>

          <Task id="regauge" art="barrel" title="Regauge a barrel" sub="The Warehouse agent checks it against book">
            <OutboxForm kind="regauge" sent="Regauge logged. The Warehouse agent drafted the difference for the back office." owner={owner} className="grid gap-3 sm:grid-cols-2">
              <BarrelSelect barrels={aging} />
              <DarkField label="Wine gallons">
                <input name="wg" type="number" step="0.01" min="0.1" required inputMode="decimal" className={`${darkField} num`} />
              </DarkField>
              <DarkField label="Proof">
                <input name="proof" type="number" step="0.1" min="1" max="200" required inputMode="decimal" className={`${darkField} num`} />
              </DarkField>
              <TempField />
              {when}
              <div className="sm:col-span-2">
                <LogButton>Save the gauge</LogButton>
              </div>
            </OutboxForm>
          </Task>

          <Task id="dump" art="barrel" title="Dump a barrel" sub="Storage to processing">
            <OutboxForm kind="dump" sent="Barrel dumped." owner={owner} className="grid gap-3 sm:grid-cols-2">
              <BarrelSelect barrels={aging} />
              <DarkField label="Into">
                <select name="intoVesselId" className={darkField}>
                  {tanks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </DarkField>
              <DarkField label="Dump gauge: wine gallons" hint="Leave blank to dump the book amount.">
                <input name="wg" type="number" step="0.01" min="0" inputMode="decimal" className={`${darkField} num`} />
              </DarkField>
              <DarkField label="Dump gauge: proof">
                <input name="proof" type="number" step="0.1" min="0" max="200" inputMode="decimal" className={`${darkField} num`} />
              </DarkField>
              <TempField />
              {when}
              <div className="sm:col-span-2">
                <LogButton>Dump</LogButton>
              </div>
            </OutboxForm>
          </Task>

          <Task id="toproc" art="spirit-safe" title="Move spirit to processing" sub="Unaged spirit, straight from a receiver">
            <OutboxForm kind="toproc" sent="Moved to processing." owner={owner} className="grid gap-3 sm:grid-cols-2">
              {hidden}
              <DarkField label="From">
                <select name="fromVesselId" className={darkField}>
                  {receivers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {pg(r.proofGallons, 1)} PG
                    </option>
                  ))}
                </select>
              </DarkField>
              <DarkField label="Into">
                <select name="intoVesselId" className={darkField}>
                  {tanks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </DarkField>
              <DarkField label="Wine gallons">
                <input name="wg" type="number" step="0.01" min="0.1" required inputMode="decimal" className={`${darkField} num`} />
              </DarkField>
              <DarkField label="Proof">
                <input name="proof" type="number" step="0.1" min="1" max="200" required inputMode="decimal" className={`${darkField} num`} />
              </DarkField>
              <TempField />
              {when}
              <div className="sm:col-span-2">
                <LogButton>Move</LogButton>
              </div>
            </OutboxForm>
          </Task>

          <Task id="bottle" art="bottle" title="Record a bottling run" sub="Tank to case goods, still in bond">
            <OutboxForm kind="bottle" sent="Bottling run recorded." owner={owner} className="grid gap-3 sm:grid-cols-2">
              {hidden}
              <DarkField label="From tank">
                <select name="fromVesselId" className={darkField}>
                  {tanks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} · {pg(t.proofGallons, 1)} PG
                    </option>
                  ))}
                </select>
              </DarkField>
              <DarkField label="Product">
                <select name="skuId" className={darkField}>
                  {m.plant.skus.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.sizeMl} mL
                    </option>
                  ))}
                </select>
              </DarkField>
              <DarkField label="Bottles filled">
                <input name="units" type="number" step="1" min="1" required inputMode="numeric" className={`${darkField} num`} />
              </DarkField>
              <DarkField label="Bottling loss (PG)" hint="Spirit lost on the line, if you measured it.">
                <input name="loss" type="number" step="0.01" min="0" inputMode="decimal" className={`${darkField} num`} />
              </DarkField>
              {when}
              <div className="sm:col-span-2">
                <LogButton>Post the run</LogButton>
              </div>
            </OutboxForm>
          </Task>

          <Task id="remove" art="bottle" title="Move bottles out of bond" sub="To the tasting room, a pickup, a sale">
            <OutboxForm kind="remove" sent="Removal recorded." owner={owner} className="grid gap-3 sm:grid-cols-2">
              {hidden}
              <DarkField label="Product">
                <select name="skuId" className={darkField}>
                  {m.plant.skus.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {cases.get(casesHolder(f.id, s.id)) ?? 0} on hand
                    </option>
                  ))}
                </select>
              </DarkField>
              <DarkField label="Bottles">
                <input name="units" type="number" step="1" min="1" required inputMode="numeric" className={`${darkField} num`} />
              </DarkField>
              <DarkField label="Where to">
                <select name="channel" className={darkField}>
                  <option value="tasting room">Tasting room</option>
                  <option value="own shop">Own shop</option>
                  <option value="pickup">Distributor pickup</option>
                  <option value="samples">Samples</option>
                </select>
              </DarkField>
              {when}
              <DarkField label="Note">
                <input name="note" className={darkField} />
              </DarkField>
              <div className="sm:col-span-2">
                <LogButton>Record removal</LogButton>
              </div>
            </OutboxForm>
          </Task>

          <Task id="loss" title="Record a loss" sub="A spill, a leak, breakage">
            <OutboxForm kind="loss" sent="Loss recorded." owner={owner} className="grid gap-3 sm:grid-cols-2">
              {hidden}
              <DarkField label="From">
                <select name="holderId" className={darkField}>
                  {vessels
                    .filter((v) => v.proofGallons > 0)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                </select>
              </DarkField>
              <DarkField label="Account">
                <select name="account" className={darkField}>
                  <option value="production">Production</option>
                  <option value="processing">Processing</option>
                  <option value="storage">Storage</option>
                </select>
              </DarkField>
              <DarkField label="Proof gallons lost">
                <input name="pg" type="number" step="0.01" min="0.01" required inputMode="decimal" className={`${darkField} num`} />
              </DarkField>
              <DarkField label="What happened">
                <input name="note" required className={darkField} />
              </DarkField>
              {when}
              <div className="sm:col-span-2">
                <LogButton>Record loss</LogButton>
              </div>
            </OutboxForm>
          </Task>
        </div>
        <datalist id="spirits">
          {["Bourbon whiskey", "Rye whiskey", "Single malt whiskey", "Silver rum", "Gold rum", "Vodka", "Gin", "Agricole rum"].map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </section>

      <section aria-labelledby="mine" className="mt-8">
        <h2 id="mine" className="font-serif text-xl font-semibold">
          Your recent entries
        </h2>
        <WaitingEntries orgId={m.org.id} />
        {mine.length ? (
          <ul className="mt-3 divide-y divide-white/10 rounded-[14px] bg-white/[0.05] ring-1 ring-white/10">
            {mine.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className={`min-w-0 flex-1 ${undone.has(e.id) ? "text-paper/40 line-through" : ""}`}>
                  <span className="text-sm font-medium">{label(e.type)}</span>{" "}
                  {e.proofGallons ? <span className="num text-sm text-paper/70">{pg(e.proofGallons)} PG</span> : null}
                  <span className="block text-xs text-paper/50">{time(e.happenedAt)}</span>
                </span>
                {undone.has(e.id) ? (
                  <span className="text-xs text-paper/50">Undone</span>
                ) : (
                  <ActionForm action={reverseAction} tone="dark">
                    <input type="hidden" name="eventId" value={e.id} />
                    <Submit className="btn min-h-12 bg-white/10 px-4 text-paper hover:bg-white/15" pendingText="…">
                      Undo
                    </Submit>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-paper/60">Nothing yet today.</p>
        )}
        <p className="mt-6 text-xs text-paper/45">
          Labels: print a QR label for every tank and barrel under{" "}
          <Link href="/app/setup/labels" className="underline underline-offset-2">
            Setup
          </Link>
          . Scanning one opens its page here.
        </p>
      </section>
    </div>
  );
}

function BarrelSelect({ barrels }: { barrels: { id: string; number: string; spirit: string | null; proofGallons: number; ageDays: number }[] }) {
  return (
    <DarkField label="Barrel">
      <select name="barrelId" required className={darkField}>
        {barrels.map((b) => (
          <Unless key={b.id} by="dumped" id={b.id}>
            <option value={b.id}>
              {b.number} · {b.spirit ?? "Spirit"} · {pg(b.proofGallons, 1)} PG · {ageLabel(b.ageDays)}
            </option>
          </Unless>
        ))}
      </select>
    </DarkField>
  );
}

function VesselTile({ v }: { v: VesselStatus }) {
  const fill = v.capacityGal ? Math.min(100, ((v.batch ? v.batch.gallons : v.wineGallons) / v.capacityGal) * 100) : 0;
  const last = v.batch?.readings[0];
  return (
    <Link
      href={`/app/floor/${v.id}`}
      className="group @container relative min-h-32 overflow-hidden sm:min-h-36 rounded-[18px] bg-white/[0.05] p-4 pb-9 ring-1 ring-white/10 transition-[transform,box-shadow,background-color] duration-300 ease-[var(--ease-out-soft)] hover:-translate-y-0.5 hover:bg-white/[0.08] hover:shadow-[0_18px_40px_-16px_rgba(0,0,0,0.7)]"
    >
      {fill > 0 && <div aria-hidden className={`liquid ${v.batch ? "opacity-25" : "opacity-35"} transition-opacity group-hover:opacity-45`} style={{ ["--fill" as string]: `${Math.max(fill, 6)}%` }} />}
      {fill > 0 && <span aria-hidden className="num absolute bottom-3 left-4 text-xs font-medium text-paper/60">{Math.round(fill)}% full</span>}
      <StageArt
        art={VESSEL_ART[v.kind]}
        size={v.kind === "fermenter" ? 72 : 84}
        ground="char"
        className={`absolute right-2.5 bottom-2 @max-[300px]:hidden ${fill > 0 ? (v.kind === "fermenter" ? "opacity-80" : "") : "opacity-45"}`}
      />
      <div className="relative pr-[88px] @max-[300px]:pr-0">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-semibold">{v.name}</p>
          <p className="text-xs text-paper/50">{VESSEL_KINDS[v.kind]}</p>
        </div>
        {v.batch ? (
          <>
            <p className="mt-2 text-base font-semibold">
              {v.batch.code} · {v.batch.spirit}
            </p>
            <p className="text-sm text-paper/65">
              Day {v.batch.days} · {pg(v.batch.gallons, 0)} gal
            </p>
            <p className="num mt-2 text-sm text-paper/80">{last ? `${last.gravity?.toFixed(3) ?? "–"} SG · ${last.tempF ?? "–"}°F · ${day(last.at)}` : "No reading yet"}</p>
          </>
        ) : v.wineGallons > 0.05 ? (
          <>
            <p className="num mt-2 text-[28px] leading-tight font-semibold tracking-[-0.035em]">{pg(v.proofGallons, 1)}</p>
            <p className="num text-sm text-paper/65">
              PG · {pg(v.wineGallons, 1)} wg at {v.proof.toFixed(1)}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-paper/45">Empty</p>
        )}
      </div>
    </Link>
  );
}

/** The spirit's temperature when it was gauged. */
function TempField() {
  return (
    <DarkField label="Temperature °F" hint="Corrected to 60°F with the TTB tables. Leave it empty if your numbers are already corrected.">
      <input name="temp" type="number" step="0.5" min="1" max="100" inputMode="decimal" className={`${darkField} num`} />
    </DarkField>
  );
}
