import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Field, PageHead } from "@/components/app/fields";
import { barrelStates, monthLabel, monthStart } from "@/core/ledger/model";
import { FIELDS, FILE_KINDS, type Field as FieldId, type FileKind, type ImportFile, KIND_FIELDS, type PlanRow, TRANSACTION_TYPES, countPlan, guessType, planFile, replay } from "@/core/migration/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../../../lib/company";
import { fixImportRowAction, mapImportAction, postImportAction, removeImportAction, undoImportAction } from "../../actions";

export const metadata = { title: "Check the rows" };

/** Rows with an edit form on the page at once; the rest show as these are settled. */
const SHOWN = 40;

export default async function ImportFilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requirePermission("approve");
  const app = wire();
  const file = await app.importFiles.open(m.org.id, id);
  if (!file) notFound();
  const vessels = m.plant.vessels.filter((v) => v.facilityId === file.facilityId);
  const base = { orgId: m.org.id, facilityId: file.facilityId, month: file.month, vessels, skus: m.plant.skus };

  let rows: PlanRow[];
  if (file.purpose === "replay") {
    // A month of transactions is read together with its barrel list: "dump barrel 218" needs to know what 218 held.
    const files = await app.importFiles.forMonth(m.org.id, file.facilityId, "replay", file.month);
    rows = replay({ ...base, files }).plans.find((p) => p.fileId === file.id)?.rows ?? [];
  } else {
    const events = (await app.ledgerReader.forOrg(m.org.id)).filter((e) => e.data?.importId !== file.id);
    rows = planFile(file, { ...base, barrels: barrelStates(m.plant.barrels, events, monthStart(file.month)), events });
  }
  const counts = countPlan(rows);
  const look = rows.filter((r) => r.state === "conflict" || r.state === "unmatched");
  const ready = rows.filter((r) => r.state === "ready");
  const skipped = rows.filter((r) => r.state === "skipped");
  const posted = !!file.postedAt;

  return (
    <div>
      <Link href="/app/switch" className="text-sm text-ink-3 hover:text-accent">
        Switch to Proofline
      </Link>
      <PageHead
        title={file.name}
        sub={file.purpose === "replay" ? `For the comparison with your filed ${monthLabel(file.month)} reports. None of it goes in your ledger.` : `Opening balances for the first of ${monthLabel(file.month)}.`}
      />
      <dl className="num mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <Count label={posted ? "In the ledger" : "Ready"} n={counts.ready} tone="text-good" />
        <Count label="Conflicts" n={counts.conflict} tone={counts.conflict ? "text-bad" : ""} />
        <Count label="Unmatched" n={counts.unmatched} tone={counts.unmatched ? "text-warn" : ""} />
        <Count label="Left out" n={counts.skipped} tone="" />
      </dl>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6 max-xl:order-2">
          {look.length > 0 && (
            <section aria-labelledby="look" className="overflow-hidden rounded-[14px] bg-card shadow-lift">
              <h2 id="look" className="px-5 pt-5 font-serif text-lg font-semibold">
                Rows to look at
              </h2>
              <p className="px-5 pt-1 pb-4 text-sm text-ink-2">Fix the value here, or leave the row out. Your spreadsheet stays as it is.</p>
              <ul className="divide-y divide-line border-t border-line">
                {look.slice(0, SHOWN).map((r) => (
                  <li key={r.n} className="px-5 py-4">
                    <RowHead row={r} />
                    <Fix file={file} row={r} open={look.length <= 3} />
                  </li>
                ))}
              </ul>
              {look.length > SHOWN && <p className="border-t border-line px-5 py-3 text-sm text-ink-3">{look.length - SHOWN} more show once these are settled. If many rows say the same thing, a column is probably matched wrong.</p>}
            </section>
          )}
          {ready.length > 0 && (
            <section aria-labelledby="ready" className="rounded-[14px] bg-card shadow-lift">
              <h2 id="ready" className="px-5 pt-5 pb-3 font-serif text-lg font-semibold">
                {posted ? "In the ledger" : file.purpose === "replay" ? "Ready to compare" : "Ready to post"}
              </h2>
              <ul className="divide-y divide-line border-t border-line">
                {ready.slice(0, 12).map((r) => (
                  <Settled key={r.n} file={file} row={r} posted={posted} />
                ))}
              </ul>
              {ready.length > 12 && (
                <details className="border-t border-line">
                  <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-accent">Show the other {ready.length - 12}</summary>
                  <ul className="divide-y divide-line border-t border-line">
                    {ready.slice(12).map((r) => (
                      <li key={r.n} className="px-5 py-2.5">
                        <RowHead row={r} />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          )}
          {skipped.length > 0 && (
            <details className="rounded-[14px] bg-card px-5 py-4 shadow-lift">
              <summary className="cursor-pointer text-sm font-medium">{skipped.length} left out</summary>
              <ul className="mt-3 divide-y divide-line">
                {skipped.map((r) => (
                  <li key={r.n} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                    <RowHead row={r} />
                    {file.fixes[String(r.n)]?.skip && !posted && (
                      <ActionForm action={fixImportRowAction} keep>
                        <input type="hidden" name="id" value={file.id} />
                        <input type="hidden" name="row" value={r.n} />
                        <Submit className="btn-ghost">Put it back</Submit>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <aside className="space-y-5 max-xl:order-1">
          {file.purpose === "opening" && (
            <section className="rounded-[14px] bg-card p-5 shadow-lift">
              {posted ? (
                <>
                  <h2 className="font-serif text-lg font-semibold">In the ledger</h2>
                  <p className="mt-1 text-sm text-ink-2">Posted by {file.postedBy}. Undoing adds a reversing entry for each row and gives you the file back to change.</p>
                  <ActionForm action={undoImportAction} keep className="mt-4">
                    <input type="hidden" name="id" value={file.id} />
                    <Submit className="btn-secondary w-full" pendingText="Undoing…">
                      Undo this import
                    </Submit>
                  </ActionForm>
                </>
              ) : (
                <ActionForm action={postImportAction} keep>
                  <input type="hidden" name="id" value={file.id} />
                  <Submit className={look.length ? "btn-secondary w-full" : "btn-primary w-full"} pendingText="Posting…">
                    Post {ready.length} row{ready.length === 1 ? "" : "s"} to the ledger
                  </Submit>
                  <p className="mt-2 text-xs text-ink-3">{look.length ? `Settle the ${look.length} row${look.length === 1 ? "" : "s"} to look at first.` : "You can undo the whole import afterwards."}</p>
                </ActionForm>
              )}
            </section>
          )}
          {!posted && <Columns file={file} open={look.length > 0} />}
          {!posted && (
            <ActionForm action={removeImportAction} keep>
              <input type="hidden" name="id" value={file.id} />
              <Submit className="btn-ghost text-bad" pendingText="Removing…">
                Remove this file
              </Submit>
            </ActionForm>
          )}
        </aside>
      </div>
    </div>
  );
}

function Count({ label, n, tone }: { label: string; n: number; tone: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <dd className={`text-2xl font-semibold tracking-[-0.02em] ${tone}`}>{n}</dd>
      <dt className="text-ink-3">{label}</dt>
    </div>
  );
}

function RowHead({ row }: { row: PlanRow }) {
  return (
    <div className="min-w-0 text-sm">
      <p>
        <span className="num mr-2 text-xs text-ink-3">Row {row.n}</span>
        <span className="font-medium">{row.title}</span>
      </p>
      {row.detail && row.state === "ready" && <p className="num text-[13px] text-ink-2">{row.detail}</p>}
      {row.reasons.map((x) => (
        <p key={x} className={`text-[13px] ${row.state === "conflict" ? "text-bad" : row.state === "unmatched" ? "text-warn" : "text-ink-3"}`}>
          {x}
        </p>
      ))}
    </div>
  );
}

/** A row that is fine as it is, with its values a tap away. */
function Settled({ file, row, posted }: { file: ImportFile; row: PlanRow; posted: boolean }) {
  return (
    <li className="px-5 py-3">
      <RowHead row={row} />
      {!posted && <Fix file={file} row={row} open={false} />}
    </li>
  );
}

/** Fields the kind reads that have a column in the file, or that a plan always needs. */
const NEEDED: Record<FileKind, FieldId[]> = {
  barrels: ["number", "spirit", "filledOn", "wineGallons", "proof"],
  stock: ["tank", "product", "spirit", "wineGallons", "proof", "units"],
  transactions: ["date", "spirit", "wineGallons", "proof", "proofGallons"],
};

function Fix({ file, row, open }: { file: ImportFile; row: PlanRow; open: boolean }) {
  const fields = KIND_FIELDS[file.kind].fields.filter((f) => f in row.values || NEEDED[file.kind].includes(f));
  return (
    <details open={open} className="mt-2">
      <summary className="cursor-pointer text-[13px] font-medium text-accent">Change this row</summary>
      <ActionForm action={fixImportRowAction} keep className="mt-3">
        <input type="hidden" name="id" value={file.id} />
        <input type="hidden" name="row" value={row.n} />
        <div className="grid gap-3 sm:grid-cols-3">
          {fields.map((f) => (
            <Field key={f} label={FIELDS[f]}>
              <input name={`v:${f}`} defaultValue={row.values[f] ?? ""} className="field" autoComplete="off" />
            </Field>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Submit className="btn-secondary">Save the row</Submit>
          <button type="submit" name="do" value="skip" className="btn-ghost">
            Leave it out
          </button>
        </div>
      </ActionForm>
    </details>
  );
}

/** Which column is which. A first guess is already filled in. */
function Columns({ file, open }: { file: ImportFile; open: boolean }) {
  const { fields, required } = KIND_FIELDS[file.kind];
  const typeCol = file.mapping.type;
  const words = file.kind === "transactions" && typeCol !== undefined ? [...new Set(file.table.rows.map((r) => (r[typeCol] ?? "").trim()).filter(Boolean))].slice(0, 60) : [];
  return (
    <details open={open} className="rounded-[14px] bg-card p-5 shadow-lift">
      <summary className="cursor-pointer font-serif text-lg font-semibold">How the file is read</summary>
      <ActionForm action={mapImportAction} keep className="mt-4 space-y-3">
        <input type="hidden" name="id" value={file.id} />
        <Field label="What it holds" hint={FILE_KINDS[file.kind].hint}>
          <select name="kind" defaultValue={file.kind} className="field">
            {(Object.keys(FILE_KINDS) as FileKind[]).filter((k) => file.purpose === "replay" || k !== "transactions").map((k) => (
              <option key={k} value={k}>
                {FILE_KINDS[k].name}
              </option>
            ))}
          </select>
        </Field>
        {words.length > 0 && (
          <fieldset className="space-y-2 border-t border-line pt-3">
            <legend className="float-left mb-2 text-[13px] font-medium text-ink-2">What the words mean</legend>
            <div className="clear-both space-y-2">
              {words.map((w) => (
                <label key={w} className="block text-sm">
                  <span className="mb-1 block text-ink-2">{w}</span>
                  <select name={`type:${w}`} defaultValue={file.types[w] ?? guessType(w) ?? ""} className="field">
                    <option value="">Choose</option>
                    {Object.entries(TRANSACTION_TYPES).map(([k, name]) => (
                      <option key={k} value={k}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <fieldset className="space-y-2 border-t border-line pt-3">
          <legend className="float-left mb-2 text-[13px] font-medium text-ink-2">Which column is which</legend>
          <div className="clear-both space-y-2">
            {fields.map((f) => (
              <label key={f} className="grid grid-cols-2 items-center gap-2 text-sm">
                <span className="text-ink-2">
                  {FIELDS[f]}
                  {required.includes(f) && <span className="text-ink-3"> (needed)</span>}
                </span>
                <select name={`col:${f}`} defaultValue={file.mapping[f] ?? ""} className="field">
                  <option value="">Not in the file</option>
                  {file.table.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Column ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </fieldset>
        <Submit className="btn-secondary w-full" pendingText="Reading…">
          Read it this way
        </Submit>
      </ActionForm>
    </details>
  );
}
