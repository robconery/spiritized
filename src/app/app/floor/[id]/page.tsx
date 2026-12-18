import Link from "next/link";
import { notFound } from "next/navigation";
import { day, pg } from "@/components/app/fields";
import { History } from "@/components/app/history";
import { StageArt, StageStrip, VESSEL_ART, VESSEL_STAGE } from "@/components/app/stage-art";
import { holderNames } from "@/core/agents/model";
import { historyOf, vesselStatuses } from "@/core/floor/model";
import { reversedIds } from "@/core/ledger/model";
import { VESSEL_KINDS } from "@/core/plant/model";
import { requireMember } from "../../../lib/company";
import { loadCompany } from "../../../lib/load";

export const metadata = { title: "Vessel" };

/** What a vessel QR label opens: what is in it now and everything that happened to it. */
export default async function VesselPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMember();
  const vessel = m.plant.vessels.find((v) => v.id === id);
  if (!vessel) notFound();
  const i = await loadCompany(m);
  const [v] = vesselStatuses([vessel], m.plant.batches, i.events, i.now);
  const history = historyOf(id, i.events).slice(0, 60);
  const facility = m.plant.facilities.find((f) => f.id === v.facilityId);
  return (
    <div>
      <Link href="/app/floor" className="text-sm text-accent hover:text-accent-2">
        ← Floor
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="lbl">
            {VESSEL_KINDS[v.kind]} · {facility?.name}
          </p>
          <h1 className="mt-1 font-serif text-[32px] font-semibold tracking-[-0.018em]">{v.name}</h1>
        </div>
        {v.capacityGal && <p className="text-sm text-ink-3">Holds {pg(v.capacityGal, 0)} gal</p>}
      </div>
      <section className="card mt-6 p-6" aria-label="Contents">
        <div className="flex items-start gap-4">
          <div className="grid min-w-0 flex-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {v.batch ? (
              <>
                <div>
                  <p className="lbl">Batch</p>
                  <p className="mt-1 text-xl font-semibold">{v.batch.code}</p>
                  <p className="text-sm text-ink-2">{v.batch.spirit}</p>
                </div>
                <div>
                  <p className="lbl">Fermenting</p>
                  <p className="num mt-1 text-xl font-semibold">Day {v.batch.days}</p>
                  <p className="text-sm text-ink-2">
                    {pg(v.batch.gallons, 0)} gal since {day(v.batch.startedAt)}
                  </p>
                </div>
                <div>
                  <p className="lbl">Last reading</p>
                  {v.batch.readings[0] ? (
                    <>
                      <p className="num mt-1 text-xl font-semibold">{v.batch.readings[0].gravity?.toFixed(3) ?? "–"} SG</p>
                      <p className="text-sm text-ink-2">
                        {v.batch.readings[0].tempF ?? "–"}°F · {day(v.batch.readings[0].at)} by {v.batch.readings[0].by}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-sm text-ink-3">None yet</p>
                  )}
                </div>
                {v.batch.recipe && <p className="text-sm text-ink-2 md:col-span-full">Recipe: {v.batch.recipe}</p>}
              </>
            ) : v.wineGallons > 0.05 ? (
              <>
                <div>
                  <p className="lbl">Proof gallons</p>
                  <p className="num mt-1 text-3xl font-semibold tracking-[-0.03em]">{pg(v.proofGallons)}</p>
                </div>
                <div>
                  <p className="lbl">Wine gallons</p>
                  <p className="num mt-1 text-3xl font-semibold tracking-[-0.03em]">{pg(v.wineGallons)}</p>
                </div>
                <div>
                  <p className="lbl">Proof</p>
                  <p className="num mt-1 text-3xl font-semibold tracking-[-0.03em]">{v.proof.toFixed(1)}</p>
                </div>
              </>
            ) : (
              <p className="text-ink-2 md:col-span-full">Empty.</p>
            )}
          </div>
          <StageArt
            art={VESSEL_ART[v.kind]}
            size={280}
            fluid
            priority
            className={`size-[132px] shrink-0 sm:size-[240px] ${v.batch || v.wineGallons > 0.05 ? "" : "opacity-45"}`}
          />
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <StageStrip current={VESSEL_STAGE[v.kind]} />
        </div>
      </section>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/app/floor#reading" className="btn-secondary">
          Log a reading
        </Link>
        <Link href="/app/floor#still" className="btn-secondary">
          Record a still run
        </Link>
        <Link href="/app/floor#fill" className="btn-secondary">
          Fill barrels
        </Link>
      </div>
      <section className="mt-8" aria-labelledby="h">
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
