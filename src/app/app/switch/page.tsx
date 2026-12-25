import Link from "next/link";
import { ActionForm, Submit } from "@/components/app/action-form";
import { Field, PageHead, dayYear, pg } from "@/components/app/fields";
import { monthLabel, monthOf, nextMonth, prevMonth } from "@/core/ledger/model";
import { FILE_KINDS, type FilePurpose, type FileSummary, type LineCheck, type Migration, compare, lineKey, openingChecks, replay, resultOf, untyped } from "@/core/migration/model";
import { type MonthReports, monthReports } from "@/core/reports/model";
import { wire } from "@/wiring";
import { requirePermission } from "../../lib/company";
import { finishSwitchAction, oldReadOnlyAction, saveCauseAction, saveFiledAction, startMigrationAction, uploadImportAction } from "./actions";

export const metadata = { title: "Switch to Proofline" };

export default async function SwitchPage() {
  const m = await requirePermission("approve");
  const app = wire();
  const facility = m.facility;
  if (!facility) return <PageHead title="Switch to Proofline" sub="Add a facility in Setup first." />;
  const move = await app.migrationReader.forFacility(m.org.id, facility.id);
  const now = app.now();

  if (!move)
    return (
      <div className="max-w-2xl">
        <Head name={facility.name} />
        <section className="mt-6 rounded-[14px] bg-card p-5 shadow-lift sm:p-6">
          <Start move={null} month={prevMonth(monthOf(now))} />
        </section>
      </div>
    );

  const first = nextMonth(move.filedMonth);
  const [files, replayFiles, events] = await Promise.all([
    app.importFiles.forFacility(m.org.id, facility.id),
    app.importFiles.forMonth(m.org.id, facility.id, "replay", move.filedMonth),
    app.ledgerReader.forOrg(m.org.id),
  ]);
  const vessels = m.plant.vessels.filter((v) => v.facilityId === facility.id);
  const r = replay({ orgId: m.org.id, facilityId: facility.id, month: move.filedMonth, vessels, skus: m.plant.skus, files: replayFiles });
  const checks = compare(move.filed, r, move.causes);
  const result = resultOf(checks);
  const gaps = untyped(move.filed, r);
  const waiting = r.plans.reduce((n, p) => n + p.rows.filter((x) => x.state === "conflict" || x.state === "unmatched").length, 0);
  const openings = openingChecks(move.filed, monthReports(events, facility.id, first), checks);
  const replays = files.filter((f) => f.purpose === "replay" && f.month === move.filedMonth);
  const opening = files.filter((f) => f.purpose === "opening" && f.month === first);
  const proven = result.done && !gaps.length;
  const landed = openings.every((c) => c.matches);
  const month = monthLabel(move.filedMonth);

  return (
    <div>
      <Head name={facility.name} />
      {move.switchedAt && (
        <div className="mt-6 flex flex-wrap items-center gap-4 rounded-[14px] bg-card p-5 shadow-lift">
          <span className="stamp">Switched</span>
          <p className="text-sm text-ink-2">
            {move.switchedBy} finished the switch on {dayYear(move.switchedAt)}. {monthLabel(first)} is the first month here. {move.oldSystem} is only for reading.
          </p>
        </div>
      )}
      <ol className="mt-6 space-y-5">
        <Step n={1} title={`${month} was the last month you filed from ${move.oldSystem}`} done>
          {!move.switchedAt && (
            <details>
              <summary className="cursor-pointer text-sm font-medium text-accent">Change this</summary>
              <div className="mt-4 max-w-xl">
                <Start move={move} month={move.filedMonth} />
              </div>
            </details>
          )}
        </Step>

        <Step n={2} title={`Bring in ${month} as it happened`} done={replays.length > 0 && waiting === 0} note={waiting ? `${waiting} row${waiting === 1 ? "" : "s"} to look at` : undefined}>
          <p className="max-w-2xl text-sm text-ink-2">
            Export these from {move.oldSystem}: the barrels, tanks and bottles you had on the first of {month}, and the month&apos;s transactions. They are only used for the comparison and never touch your ledger.
          </p>
          <Files files={replays} />
          {!move.switchedAt && <Upload purpose="replay" />}
        </Step>

        <Step n={3} title="Compare with what you filed" done={proven} note={result.total ? `${result.matched} match, ${result.explained} explained, ${result.open} open` : undefined}>
          {replays.length === 0 ? (
            <p className="text-sm text-ink-2">Bring in {month} first.</p>
          ) : (
            <div className="space-y-6">
              {checks.length > 0 && <Checks checks={checks} fixed={!!move.switchedAt} />}
              {checks.length > 0 && gaps.length > 0 && (
                <p className="rounded-xl bg-warn/8 px-4 py-3 text-sm text-ink-2">
                  {gaps.length} more line{gaps.length === 1 ? " has" : "s have"} a number in the rebuilt month and nothing typed below: {gaps.slice(0, 6).map((g) => `${g.form} line ${g.no} (${g.label.toLowerCase()})`).join(", ")}
                  {gaps.length > 6 ? " and others" : ""}. Type 0 if the box was empty.
                </p>
              )}
              {!move.switchedAt && <Filed move={move} reports={r.reports} month={month} />}
            </div>
          )}
        </Step>

        <Step n={4} id="opening" title={`Open ${monthLabel(first)} with what is on hand`} done={landed} note={opening.some((f) => !f.postedAt) ? "Not in the ledger yet" : undefined}>
          <p className="max-w-2xl text-sm text-ink-2">
            Upload your barrel sheet and a list of tanks and bottles as they stood on the first of {monthLabel(first)}. Each barrel comes in with its number, fill date and entry proof. You check the rows, then post them.
          </p>
          <Files files={opening} />
          {!move.switchedAt && <Upload purpose="opening" />}
          <table className="mt-5 w-full max-w-2xl text-sm">
            <caption className="mb-1 text-left text-[13px] font-medium text-ink-2">Closing lines you filed for {month}, against the opening balances here</caption>
            <thead className="text-left text-xs text-ink-3">
              <tr>
                <th className="py-1.5 font-medium">Account</th>
                <th className="py-1.5 text-right font-medium">Filed</th>
                <th className="py-1.5 text-right font-medium">Here</th>
                <th className="w-24 py-1.5 text-right font-medium"><span className="sr-only">Result</span></th>
              </tr>
            </thead>
            <tbody>
              {openings.map((c) => (
                <tr key={c.label} className="border-t border-line">
                  <td className="py-2">
                    {c.label}
                    {c.corrected !== null && <span className="num block text-xs text-ink-3">Rebuilt to {pg(c.corrected)}; the filed number has a known mistake</span>}
                  </td>
                  <td className="num py-2 text-right">{c.filed === null ? "Not typed" : pg(c.filed)}</td>
                  <td className="num py-2 text-right">{pg(c.opening)}</td>
                  <td className={`py-2 text-right text-xs font-medium ${c.matches ? "text-good" : "text-warn"}`}>{c.matches ? "Matches" : c.filed === null ? "" : "Differs"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Step>

        <Step n={5} title={`Set ${move.oldSystem} to read-only`} done={!!move.oldReadOnlyAt}>
          <p className="max-w-2xl text-sm text-ink-2">
            Take away everyone&apos;s right to add entries in {move.oldSystem}, and keep it readable until its term ends. Proofline can&apos;t do that for you, so tell it when it&apos;s done.
          </p>
          {!move.switchedAt && (
            <ActionForm action={oldReadOnlyAction} keep className="mt-4">
              <input type="hidden" name="readOnly" value={move.oldReadOnlyAt ? "no" : "yes"} />
              <Submit className="btn-secondary">{move.oldReadOnlyAt ? "It takes entries again" : "It's read-only now"}</Submit>
            </ActionForm>
          )}
          {move.oldReadOnlyAt && (
            <p className="mt-3 text-xs text-ink-3">
              Noted by {move.oldReadOnlyBy} on {dayYear(move.oldReadOnlyAt)}.
            </p>
          )}
        </Step>

        {!move.switchedAt && (
          <Step n={6} title="Finish the switch" done={false}>
            <p className="max-w-2xl text-sm text-ink-2">
              This works once every filed line matches or has a cause, the opening balances agree with what you filed, and {move.oldSystem} is read-only.
            </p>
            <ActionForm action={finishSwitchAction} keep className="mt-4">
              <Submit className={proven && landed && move.oldReadOnlyAt ? "btn-primary" : "btn-secondary"} pendingText="Checking…">
                Finish the switch
              </Submit>
            </ActionForm>
          </Step>
        )}
      </ol>
    </div>
  );
}

function Head({ name }: { name: string }) {
  return <PageHead title="Switch to Proofline" sub={`Prove your last filed month at ${name} first, then move your barrels, tanks and bottles over at a month boundary.`} />;
}

function Step({ n, title, done, note, id, children }: { n: number; title: string; done: boolean; note?: string; id?: string; children: React.ReactNode }) {
  return (
    <li id={id} className="scroll-mt-24 rounded-[14px] bg-card p-5 shadow-lift sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span aria-hidden className={`num grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold ${done ? "bg-good text-white" : "bg-sunk text-ink-2"}`}>
          {done ? "✓" : n}
        </span>
        <h2 className="min-w-0 flex-1 font-serif text-lg leading-snug font-semibold">
          {title}
          {done && <span className="sr-only"> (done)</span>}
        </h2>
        {note && <span className="num text-xs font-medium text-ink-3 max-sm:basis-full max-sm:pl-10">{note}</span>}
      </div>
      <div className="mt-3 sm:pl-10">{children}</div>
    </li>
  );
}

function Start({ move, month }: { move: Migration | null; month: string }) {
  return (
    <ActionForm action={startMigrationAction} keep className="space-y-4">
      <Field label="What you use now">
        <input name="oldSystem" required maxLength={80} defaultValue={move?.oldSystem ?? "Ekos"} className="field" />
      </Field>
      <Field label="Last month you filed from it" hint={move ? "A different month clears the numbers and causes you typed for this one." : "The switch happens on the first of the month after this one."}>
        <input name="filedMonth" type="month" required defaultValue={month} className="field" />
      </Field>
      <Submit>{move ? "Save" : "Start"}</Submit>
    </ActionForm>
  );
}

function Upload({ purpose }: { purpose: FilePurpose }) {
  return (
    <ActionForm action={uploadImportAction} className="mt-4 max-w-xl space-y-3">
      <input type="hidden" name="purpose" value={purpose} />
      <Field label="Spreadsheet" hint="Excel (.xlsx) or CSV, up to 5 MB. An export or your own sheet, in any column order.">
        <input type="file" name="file" accept=".csv,.tsv,.txt,.xlsx" className="field file:mr-3 file:rounded-md file:border-0 file:bg-sunk-2 file:px-3 file:py-1.5 file:text-sm" />
      </Field>
      <details className="text-sm">
        <summary className="cursor-pointer text-ink-2">Or paste the rows</summary>
        <textarea name="text" rows={5} aria-label="Rows, headings first" className="field num mt-2 text-[13px]" />
      </details>
      <Submit className="btn-secondary" pendingText="Reading…">
        Read the file
      </Submit>
    </ActionForm>
  );
}

function Files({ files }: { files: FileSummary[] }) {
  if (!files.length) return null;
  return (
    <ul className="mt-4 max-w-2xl divide-y divide-line border-y border-line">
      {files.map((f) => (
        <li key={f.id}>
          <Link href={`/app/switch/file/${f.id}`} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm hover:text-accent">
            <span className="min-w-0">
              <span className="block truncate font-medium">{f.name}</span>
              <span className="text-xs text-ink-3">
                {FILE_KINDS[f.kind].name}, {f.rows} row{f.rows === 1 ? "" : "s"}, uploaded by {f.uploadedBy}
              </span>
            </span>
            <span className={`shrink-0 text-xs font-medium ${f.postedAt ? "text-good" : "text-accent"}`}>{f.postedAt ? "In the ledger" : "Check the rows"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const amount = (v: number, unit: string) => (unit === "usd" ? `$${pg(v)}` : pg(v));
const STATES: Record<LineCheck["state"], { text: string; tone: string }> = {
  open: { text: "Open", tone: "text-bad" },
  explained: { text: "Explained", tone: "text-warn" },
  match: { text: "Matches", tone: "text-good" },
};

/** The filed lines against the rebuilt month. Open ones first, matches folded away. */
function Checks({ checks, fixed }: { checks: LineCheck[]; fixed: boolean }) {
  const off = [...checks.filter((c) => c.state === "open"), ...checks.filter((c) => c.state === "explained")];
  const same = checks.filter((c) => c.state === "match");
  return (
    <div className="border-y border-line">
      {off.length === 0 && <p className="py-3 text-sm font-medium text-good">Every line you typed matches.</p>}
      <ul className="divide-y divide-line">
        {off.map((c) => (
          <li key={c.key} className="py-3 text-sm">
            <Row check={c} />
            {c.causeBy === "proofline" && <p className="mt-1 text-[13px] text-ink-2">{c.cause}</p>}
            {c.causeBy !== "proofline" && !fixed && (
              <ActionForm action={saveCauseAction} keep className="mt-2 max-w-xl">
                <div className="flex gap-2">
                  <input name={`cause:${c.key}`} defaultValue={c.cause ?? ""} maxLength={500} aria-label={`Cause of the difference on ${c.form} line ${c.no}`} placeholder="Why it differs" className="field min-w-0 flex-1" />
                  <Submit className="btn-secondary">Save</Submit>
                </div>
              </ActionForm>
            )}
            {c.causeBy === "person" && fixed && <p className="mt-1 text-[13px] text-ink-2">{c.cause}</p>}
          </li>
        ))}
      </ul>
      {same.length > 0 && (
        <details className="border-t border-line first:border-t-0">
          <summary className="cursor-pointer py-3 text-sm text-ink-2">
            {same.length} line{same.length === 1 ? " matches" : "s match"}
          </summary>
          <ul className="divide-y divide-line border-t border-line">
            {same.map((c) => (
              <li key={c.key} className="py-2 text-sm">
                <Row check={c} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Row({ check: c }: { check: LineCheck }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1fr)_110px_110px_84px]">
      <span className="col-span-2 sm:col-span-1">
        <span className="num mr-2 text-xs text-ink-3">
          {c.form} line {c.no}
        </span>
        {c.label}
      </span>
      <span className="num text-ink-2 sm:text-right">
        <span className="mr-1 text-xs text-ink-3 sm:sr-only">Filed</span>
        {amount(c.filed, c.unit)}
      </span>
      <span className="num text-right">
        <span className="mr-1 text-xs text-ink-3 sm:sr-only">Rebuilt</span>
        {amount(c.replayed, c.unit)}
      </span>
      <span className={`text-xs font-medium sm:text-right ${STATES[c.state].tone}`}>{STATES[c.state].text}</span>
    </div>
  );
}

/** Boxes for the numbers on the filed forms. Lines the rebuilt month uses come first; the others fold away. */
function Filed({ move, reports, month }: { move: Migration; reports: MonthReports; month: string }) {
  return (
    <ActionForm action={saveFiledAction} keep>
      <p className="max-w-2xl text-sm text-ink-2">
        Type the numbers from the {month} reports you filed. Leave a box empty when you haven&apos;t looked at that line yet, and type 0 when the form had nothing on it.
      </p>
      <div className="mt-4 space-y-3">
        {reports.reports.map((r) => {
          const lines = r.lines.map((l) => ({ ...l, key: lineKey(r.id, l.part, l.no) }));
          const typed = lines.filter((l) => l.key in move.filed).length;
          const main = lines.filter((l) => l.value !== 0 || l.total || l.key in move.filed);
          const rest = lines.filter((l) => !main.includes(l));
          return (
            <details key={r.id} open={typed === 0 && Object.keys(move.filed).length === 0 && r.id === "5110.11"} className="rounded-xl bg-sunk/50 px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium">
                <span className="num text-accent">{r.id}</span> {r.title}
                <span className="ml-2 text-xs font-normal text-ink-3">{typed ? `${typed} typed` : "Nothing typed"}</span>
              </summary>
              <div className="mt-3 space-y-4">
                {r.parts.map((p) => {
                  const mine = main.filter((l) => l.part === p.id);
                  const others = rest.filter((l) => l.part === p.id);
                  return (
                    <fieldset key={p.id} className="space-y-1.5">
                      {r.parts.length > 1 && <legend className="mb-1.5 text-[13px] font-semibold text-ink-2">{p.title}</legend>}
                      {mine.map((l) => (
                        <Box key={l.key} line={l} value={move.filed[l.key]} />
                      ))}
                      {others.length > 0 && (
                        <details className="pt-1">
                          <summary className="cursor-pointer text-xs text-ink-3">
                            {others.length} line{others.length === 1 ? "" : "s"} with nothing on {others.length === 1 ? "it" : "them"} in the rebuilt month
                          </summary>
                          <div className="mt-2 space-y-1.5">
                            {others.map((l) => (
                              <Box key={l.key} line={l} value={undefined} />
                            ))}
                          </div>
                        </details>
                      )}
                    </fieldset>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>
      <Submit className="btn-primary mt-4" pendingText="Comparing…">
        Save and compare
      </Submit>
    </ActionForm>
  );
}

function Box({ line, value }: { line: { key: string; no: string; label: string; unit: string; part: string }; value: number | undefined }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span className="min-w-0">
        <span className="num mr-2 inline-block w-7 text-xs text-ink-3">{line.no}</span>
        {line.label}
      </span>
      <input name={`filed:${line.key}`} inputMode="decimal" defaultValue={value ?? ""} autoComplete="off" className="field num w-32 shrink-0 text-right" />
    </label>
  );
}
