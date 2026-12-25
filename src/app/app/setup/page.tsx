import Link from "next/link";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Field, PageHead } from "@/components/app/fields";
import { FACILITY_KINDS, VESSEL_KINDS, money } from "@/core/plant/model";
import { requirePermission } from "../../lib/company";
import { addFacilityAction, addSkuAction, addVesselAction, repriceSkuAction, updateCompanyAction } from "../actions";

export const metadata = { title: "Setup" };

export default async function Setup({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const m = await requirePermission("setup");
  const { welcome } = await searchParams;
  const { facilities, vessels, skus, barrels } = m.plant;
  const here = m.facility;

  return (
    <div>
      {welcome && (
        <div className="mb-6 rounded-[14px] bg-char p-5 text-[#f4efe6]">
          <p className="font-serif text-xl font-semibold">{m.org.name} is ready.</p>
          <p className="mt-1 text-sm text-[#cbbfae]">
            We added a distillery with four fermenters, a still and a receiver. Rename or add to them below, add your products, then <Link href="/app/switch" className="underline underline-offset-2">bring your barrels over</Link> and print QR labels for the floor.
          </p>
        </div>
      )}
      <PageHead title="Setup" sub="Your company, facilities, tanks and products.">
        <Link href="/app/switch" className="btn-secondary">
          Switch from another system
        </Link>
        <Link href="/app/setup/labels" className="btn-secondary">
          Print QR labels
        </Link>
      </PageHead>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <Card title="Company" id="company">
          <ActionForm action={updateCompanyAction} keep className="space-y-3">
            <Field label="Company name">
              <input name="name" required defaultValue={m.org.name} className="field" />
            </Field>
            <Field label="Address on invoices" hint="Street, town, state. Printed at the top of every invoice.">
              <textarea name="address" rows={3} defaultValue={m.org.address ?? ""} className="field" />
            </Field>
            <Submit>Save</Submit>
          </ActionForm>
        </Card>

        <Card title="Facilities" id="facilities">
          <ul className="divide-y divide-line">
            {facilities.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <b className="block truncate font-medium">{f.name}</b>
                  <span className="text-xs text-ink-3">
                    {FACILITY_KINDS[f.kind]}
                    {f.registry && <span className="num"> · {f.registry}</span>}
                    {f.location && ` · ${f.location}`}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-ink-3">
                  {vessels.filter((v) => v.facilityId === f.id).length} vessels · {barrels.filter((b) => b.facilityId === f.id).length} barrels
                </span>
              </li>
            ))}
          </ul>
          <details className="mt-3 rounded-lg bg-sunk px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium">Add a facility</summary>
            <ActionForm action={addFacilityAction} className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Name" className="sm:col-span-2">
                <input name="name" required placeholder="Oʻahu tasting room" className="field" />
              </Field>
              <Field label="Kind">
                <select name="kind" className="field">
                  {Object.entries(FACILITY_KINDS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="TTB registry number" hint="DSP number, if it has one">
                <input name="registry" className="field num" />
              </Field>
              <Field label="Town or district" className="sm:col-span-2">
                <input name="location" className="field" />
              </Field>
              <div className="sm:col-span-2">
                <Submit>Add facility</Submit>
              </div>
            </ActionForm>
          </details>
        </Card>

        <Card title={`Vessels${here && facilities.length > 1 ? ` at ${here.name}` : ""}`} id="vessels">
          {here ? (
            <>
              <ul className="grid gap-2 sm:grid-cols-2">
                {vessels
                  .filter((v) => v.facilityId === here.id)
                  .map((v) => (
                    <li key={v.id} className="flex items-center justify-between rounded-lg bg-sunk px-3 py-2 text-sm">
                      <Link href={`/app/floor/${v.id}`} className="font-medium hover:text-accent">
                        {v.name}
                      </Link>
                      <span className="text-xs text-ink-3">
                        {VESSEL_KINDS[v.kind]}
                        {v.capacityGal ? ` · ${v.capacityGal} gal` : ""}
                      </span>
                    </li>
                  ))}
              </ul>
              <ActionForm action={addVesselAction} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_110px_auto] sm:items-end">
                <input type="hidden" name="facilityId" value={here.id} />
                <Field label="Name">
                  <input name="name" required placeholder="FV-5" className="field" />
                </Field>
                <Field label="Kind">
                  <select name="kind" className="field">
                    {Object.entries(VESSEL_KINDS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Gallons">
                  <input name="capacity" inputMode="decimal" className="field num" />
                </Field>
                <Submit>Add</Submit>
              </ActionForm>
            </>
          ) : (
            <p className="text-sm text-ink-2">Add a facility first.</p>
          )}
        </Card>

        <Card title="Products" id="products">
          {skus.length ? (
            <ul className="divide-y divide-line">
              {skus.map((s) => (
                <li key={s.id} className="py-1 text-sm">
                  <details>
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 hover:text-accent [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0">
                        <b className="block truncate font-medium">{s.name}</b>
                        <span className="num text-xs text-ink-3">
                          {s.code} · {s.sizeMl} ml · {s.proof} proof · {s.casePack} a case
                        </span>
                      </span>
                      <span className="num shrink-0">{money(s.priceCents)}</span>
                    </summary>
                    <ActionForm action={repriceSkuAction} keep className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 pt-2 pb-3">
                      <input type="hidden" name="id" value={s.id} />
                      <Field label="Price ($)">
                        <input name="price" inputMode="decimal" required defaultValue={(s.priceCents / 100).toFixed(2)} className="field num" />
                      </Field>
                      <Field label="Bottles in a case">
                        <input name="casePack" inputMode="numeric" required defaultValue={s.casePack} className="field num" />
                      </Field>
                      <Submit className="btn-secondary">Save</Submit>
                    </ActionForm>
                  </details>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">No products yet. Add each bottle you sell so bottling and invoices can use it.</p>
          )}
          <details className="mt-3 rounded-lg bg-sunk px-4 py-3" open={!skus.length}>
            <summary className="cursor-pointer text-sm font-medium">Add a product</summary>
            <ActionForm action={addSkuAction} className="mt-3 grid grid-cols-2 gap-3">
              <Field label="Name" className="col-span-2">
                <input name="name" required placeholder="Single Malt 750 ml" className="field" />
              </Field>
              <Field label="Code">
                <input name="code" required placeholder="SM-750" className="field num" />
              </Field>
              <Field label="Bottle size (ml)">
                <input name="size" inputMode="numeric" defaultValue={750} className="field num" />
              </Field>
              <Field label="Proof">
                <input name="proof" inputMode="decimal" defaultValue={80} className="field num" />
              </Field>
              <Field label="Wholesale price ($)">
                <input name="price" inputMode="decimal" className="field num" />
              </Field>
              <Field label="Bottles in a case">
                <input name="casePack" inputMode="numeric" defaultValue={6} className="field num" />
              </Field>
              <div className="col-span-2">
                <Submit>Add product</Submit>
              </div>
            </ActionForm>
          </details>
        </Card>
      </div>
    </div>
  );
}

function Card({ title, id, children }: { title: string; id: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-[14px] bg-card p-5 shadow-lift">
      <h2 id={id} className="mb-3 font-serif text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
