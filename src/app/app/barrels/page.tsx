import Link from "next/link";
import { Vessel } from "@/components/app/vessel";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Empty, Field, PageHead, dayYear, pg } from "@/components/app/fields";
import { ageLabel, barrelStates, monthLabel, monthOf, turningThisMonth } from "@/core/ledger/model";
import { requireMember } from "../../lib/company";
import { loadCompany } from "../../lib/load";
import { addBarrelsAction } from "../actions";

export const metadata = { title: "Barrels" };

export default async function Barrels({ searchParams }: { searchParams: Promise<{ q?: string; spirit?: string; year?: string; show?: string }> }) {
  const m = await requireMember();
  const i = await loadCompany(m);
  const sp = await searchParams;
  const f = m.facility;
  const all = barrelStates(m.plant.barrels.filter((b) => !f || b.facilityId === f.id), i.events, i.now);
  const q = (sp.q ?? "").trim().toUpperCase();
  if (q) {
    const exact = all.find((b) => b.number.toUpperCase() === q || b.number.toUpperCase().endsWith(`-${q.padStart(4, "0")}`));
    if (exact) return <Redirect to={`/app/barrels/${exact.id}`} />;
  }
  const show = sp.show ?? "aging";
  const list = all
    .filter((b) => (show === "all" ? true : b.status === show))
    .filter((b) => !q || b.number.toUpperCase().includes(q))
    .filter((b) => !sp.spirit || b.spirit === sp.spirit)
    .filter((b) => !sp.year || (b.filledAt && String(b.filledAt.getUTCFullYear()) === sp.year))
    .sort((a, b) => a.number.localeCompare(b.number));
  const spirits = [...new Set(all.map((b) => b.spirit).filter(Boolean))] as string[];
  const years = [...new Set(all.map((b) => b.filledAt?.getUTCFullYear()).filter(Boolean))].sort() as number[];
  const month = monthOf(i.now);
  const turning = turningThisMonth(all, month);
  const aging = all.filter((b) => b.status === "aging");
  const nextNo = Math.max(0, ...all.map((b) => Number(/(\d+)$/.exec(b.number)?.[1] ?? 0))) + 1;
  const prefix = /^(.*)-\d+$/.exec(all[0]?.number ?? "")?.[1] ?? "B";

  return (
    <div>
      <PageHead
        title="Barrels"
        sub={
          <>
            {aging.length} aging · <span className="num">{pg(aging.reduce((s, b) => s + b.proofGallons, 0), 1)}</span> PG in storage · {all.length - aging.length} empty
          </>
        }
      >
        <Link href="/app/setup/labels" className="btn-secondary">
          Print labels
        </Link>
      </PageHead>

      {turning.length > 0 && (
        <section className="card mt-6 p-5" aria-labelledby="turning">
          <h2 id="turning" className="font-serif text-lg font-semibold">
            Turning {turning[0].years} this month
          </h2>
          <p className="mt-1 text-sm text-ink-2">These barrels reach a whole year of age in {monthLabel(month)}. Two years is the minimum for a &quot;straight&quot; whiskey.</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {turning.map(({ barrel, years }) => (
              <li key={barrel.id}>
                <Link href={`/app/barrels/${barrel.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-sunk px-3 text-sm hover:bg-sunk-2">
                  <span className="num font-semibold">{barrel.number}</span>
                  <span className="text-ink-2">
                    {years} yr · {barrel.spirit}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form className="mt-6 flex flex-wrap items-end gap-3" aria-label="Filter barrels">
        <Field label="Number">
          <input name="q" defaultValue={sp.q} className="field w-36" placeholder="SD-0312" />
        </Field>
        <Field label="Spirit">
          <select name="spirit" defaultValue={sp.spirit ?? ""} className="field w-48">
            <option value="">All spirits</option>
            {spirits.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Filled in">
          <select name="year" defaultValue={sp.year ?? ""} className="field w-32">
            <option value="">Any year</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </Field>
        <Field label="Showing">
          <select name="show" defaultValue={show} className="field w-32">
            <option value="aging">Aging</option>
            <option value="empty">Empty</option>
            <option value="all">All</option>
          </select>
        </Field>
        <button className="btn-secondary">Filter</button>
      </form>

      <div className="card mt-4 overflow-x-auto">
        {list.length ? (
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="text-xs text-ink-3">
                {["Barrel", "Spirit", "Filled", "Age", "Rack", "Entry proof", "Wine gal", "Proof", "PG", "Last gauge"].map((h, n) => (
                  <th key={h} scope="col" className={`px-3 py-3 font-medium whitespace-nowrap ${n >= 5 && n <= 8 ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id} className="border-t border-line transition-colors hover:bg-spirit/[0.07] [&>td]:whitespace-nowrap">
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <Link href={`/app/barrels/${b.id}`} className="num inline-flex items-center gap-2.5 font-semibold text-ink hover:text-accent">
                      <Vessel fill={b.sizeGal ? b.wineGallons / b.sizeGal : 0} className="h-6 w-2.5" />
                      {b.number}
                    </Link>
                    {b.pendingGauge && (
                      <span title="Gauge waiting for approval" className="ml-2 inline-flex items-center gap-1 align-middle text-[11px] font-semibold text-warn">
                        <span aria-hidden className="relative flex size-2">
                          <span className="absolute inline-flex size-full animate-ping rounded-full bg-spirit opacity-60" />
                          <span className="relative inline-flex size-2 rounded-full bg-spirit" />
                        </span>
                        <span className="sr-only">Gauge waiting</span>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-ink-2">{b.spirit ?? "Empty"}</td>
                  <td className="px-3 py-2.5 text-ink-2">{b.filledAt ? dayYear(b.filledAt) : "–"}</td>
                  <td className="px-3 py-2.5">{b.filledAt ? ageLabel(b.ageDays) : "–"}</td>
                  <td className="px-3 py-2.5 text-ink-2">{b.rack ?? "–"}</td>
                  <td className="num px-3 py-2.5 text-right">{b.entryProof?.toFixed(1) ?? "–"}</td>
                  <td className="num px-3 py-2.5 text-right">{b.wineGallons ? pg(b.wineGallons) : "–"}</td>
                  <td className="num px-3 py-2.5 text-right">{b.proof ? b.proof.toFixed(1) : "–"}</td>
                  <td className="num px-3 py-2.5 text-right font-medium">{b.proofGallons ? pg(b.proofGallons) : "–"}</td>
                  <td className="px-3 py-2.5 text-ink-2">{b.lastGaugedAt ? dayYear(b.lastGaugedAt) : "Never"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-6">
            {all.length ? (
              <Empty title="No barrels match">Change the filters, or add barrels below.</Empty>
            ) : (
              <Empty
                title="No barrels yet"
                art="barrel"
                action={
                  m.can("log") && f ? (
                    <a href="#add" className="btn-primary">
                      Add barrels
                    </a>
                  ) : undefined
                }
              >
                Each barrel gets a number and a QR label.
              </Empty>
            )}
          </div>
        )}
      </div>

      {m.can("log") && f && (
        <section className="card mt-8 p-5 sm:p-6" aria-labelledby="add">
          <h2 id="add" className="font-serif text-lg font-semibold">
            Add empty barrels
          </h2>
          <ActionForm action={addBarrelsAction} className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <input type="hidden" name="facilityId" value={f.id} />
            <Field label="Number prefix">
              <input name="prefix" defaultValue={prefix} className="field" />
            </Field>
            <Field label="Start at">
              <input name="start" type="number" min="1" defaultValue={nextNo} className="field num" />
            </Field>
            <Field label="How many">
              <input name="count" type="number" min="1" max="200" defaultValue={10} className="field num" />
            </Field>
            <Field label="Size (gal)">
              <input name="size" type="number" step="1" defaultValue={53} className="field num" />
            </Field>
            <Field label="Cooperage">
              <input name="cooperage" className="field" />
            </Field>
            <Field label="Rack">
              <input name="rack" className="field" placeholder="Rack E-1" />
            </Field>
            <input type="hidden" name="char" value="" />
            <div className="sm:col-span-3 lg:col-span-6">
              <Submit className="btn-secondary">Add barrels</Submit>
            </div>
          </ActionForm>
        </section>
      )}
    </div>
  );
}

function Redirect({ to }: { to: string }) {
  return (
    <p>
      Found it. <Link href={to}>Open the barrel</Link>
      <meta httpEquiv="refresh" content={`0; url=${to}`} />
    </p>
  );
}
