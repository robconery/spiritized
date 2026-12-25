import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/app/action-form";
import { CopyValue, PrintButton } from "@/components/app/copy";
import { Field, PageHead, pg, time } from "@/components/app/fields";
import { holderNames } from "@/core/agents/model";
import { closeBlockers, closedReports, statusOf } from "@/core/close/model";
import { dueDate, label, monthLabel, nextMonth, prevMonth } from "@/core/ledger/model";
import { money } from "@/core/plant/model";
import { MAPPING, type Report, type ReportLine, type Unit, packetFields } from "@/core/reports/model";
import { requirePermission } from "../../../lib/company";
import { loadCompany } from "../../../lib/load";
import { closeMonthAction, markFiledAction } from "../../actions";

export const metadata = { title: "Month reports" };

export default async function MonthPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  if (!/^\d{4}-\d{2}$/.test(month)) notFound();
  const m = await requirePermission("close");
  const i = await loadCompany(m);
  const facility = m.facility;
  if (!facility) notFound();

  const names = holderNames(m.plant);
  const { reasons, reports: live } = closeBlockers({ events: i.events, names, drafts: i.drafts, periods: i.periods, facilityId: facility.id, month, now: i.now });
  const status = statusOf(i.periods, facility.id, month);
  const period = i.periods.find((p) => p.facilityId === facility.id && p.month === month);
  // A closed month keeps the lines it was closed with, whatever changes in the mapping later.
  const reports = closedReports(period) ?? live;
  const locked = status === "closed" || status === "filed";
  const byId = new Map(i.events.map((e) => [e.id, e]));
  const fields = packetFields(reports);
  const flagged = reports.reports.flatMap((r) => r.lines).filter((l) => l.flag);

  return (
    <div>
      <nav aria-label="Months" className="mb-3 flex items-center gap-4 text-sm print:hidden">
        <Link href="/app/close" className="text-ink-3 hover:text-accent">All months</Link>
        <Link href={`/app/close/${prevMonth(month)}`} className="text-ink-3 hover:text-accent">← {monthLabel(prevMonth(month), "short")}</Link>
        <Link href={`/app/close/${nextMonth(month)}`} className="text-ink-3 hover:text-accent">{monthLabel(nextMonth(month), "short")} →</Link>
      </nav>
      <PageHead
        title={`${monthLabel(month)} reports`}
        sub={
          <span>
            {facility.name}
            {facility.registry && <span className="num text-ink-3"> · {facility.registry}</span>} · due {dueDate(month).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}
          </span>
        }
      >
        <PrintButton>Print reports</PrintButton>
      </PageHead>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <ReviewNote />
          {reports.reports.map((r) => (
            <section key={r.id} aria-labelledby={`r-${r.id}`} className="overflow-hidden rounded-[14px] bg-card shadow-lift print:break-inside-avoid print:shadow-none">
              <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-3.5">
                <h2 id={`r-${r.id}`} className="font-serif text-lg font-semibold">
                  <span className="num mr-2 text-accent">{r.id}</span>
                  {r.title}
                  <span className="ml-2 font-sans text-xs font-normal text-ink-3">{r.revision}</span>
                </h2>
                <span className={`text-xs font-medium ${r.balanced ? "text-good" : "text-bad"}`}>{r.balanced ? "Balances" : "Doesn't balance"}</span>
              </header>
              <Parts report={r} find={(ids) => ids.map((id) => byId.get(id)).filter((e) => e !== undefined)} names={names} />
              {r.note && <p className="border-t border-line px-5 py-2.5 text-xs text-ink-3">{r.note}</p>}
            </section>
          ))}
        </div>

        <aside className="space-y-5 print:hidden">
          <section aria-labelledby="state" className="rounded-[14px] bg-card p-5 shadow-lift">
            <h2 id="state" className="lbl">Where this month stands</h2>
            {status === "filed" ? (
              <div className="mt-3">
                <span className="stamp">Filed</span>
                <p className="mt-3 text-sm text-ink-2">
                  Filed {period?.filedAt ? time(period.filedAt) : ""}. Pay.gov confirmation <b className="num">{period?.confirmation}</b>.
                </p>
              </div>
            ) : status === "closed" ? (
              <div className="mt-3">
                <p className="text-sm text-ink-2">
                  Closed by {period?.closedBy} {period?.closedAt ? time(period.closedAt) : ""}. Entries in {monthLabel(month)} are locked. File in Pay.gov, then record the confirmation number here.
                </p>
                <ActionForm action={markFiledAction} className="mt-4">
                  <input type="hidden" name="month" value={month} />
                  <input type="hidden" name="facilityId" value={facility.id} />
                  <Field label="Pay.gov confirmation number">
                    <input name="confirmation" required className="field num" autoComplete="off" />
                  </Field>
                  <Submit className="btn-primary mt-3 w-full">Mark filed</Submit>
                </ActionForm>
              </div>
            ) : reasons.length ? (
              <div className="mt-3">
                <p className="text-sm font-medium">Before this month can close:</p>
                <ul className="mt-2 space-y-2 text-sm text-ink-2">
                  {reasons.map((x) => (
                    <li key={x} className="flex gap-2">
                      <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warn" />
                      {x}
                    </li>
                  ))}
                </ul>
                <Link href="/app" className="mt-4 inline-block text-sm font-medium text-accent hover:text-accent-2">Go to the inbox</Link>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-sm text-ink-2">
                  Every draft is decided, nothing is negative and every report balances.{flagged.length ? ` ${flagged.length} line${flagged.length === 1 ? " is" : "s are"} flagged as unusual; read ${flagged.length === 1 ? "it" : "them"} first.` : ""}
                </p>
                <ActionForm action={closeMonthAction} className="mt-4">
                  <input type="hidden" name="month" value={month} />
                  <input type="hidden" name="facilityId" value={facility.id} />
                  <Submit className="btn-primary w-full" pendingText="Closing…">Close {monthLabel(month)}</Submit>
                  <p className="mt-2 text-xs text-ink-3">Closing locks this month&apos;s entries and builds the filing packet. It files nothing.</p>
                </ActionForm>
              </div>
            )}
          </section>

          <section aria-labelledby="excise" className="rounded-[14px] bg-char p-5 text-[#f4efe6]">
            <h2 id="excise" className="text-xs font-medium tracking-[0.08em] text-[#cbbfae] uppercase">Excise for {monthLabel(month, "short")}</h2>
            <p className="num mt-2 text-[34px] leading-none font-semibold tracking-[-0.03em]">{money(Math.round(reports.exciseDue * 100))}</p>
            <p className="mt-2 text-sm text-[#cbbfae]">on {pg(reports.taxpaidPg)} proof gallons removed taxpaid</p>
          </section>

          {locked && (
            <section aria-labelledby="packet" className="rounded-[14px] bg-card p-5 shadow-lift">
              <h2 id="packet" className="font-serif text-lg font-semibold">Filing packet</h2>
              <p className="mt-1 text-sm text-ink-2">Every box with something in it, in form order. Tap a value to copy it. Leave the other boxes blank.</p>
              <dl className="mt-3 divide-y divide-line">
                {fields.map((f) => (
                  <div key={`${f.report}-${f.no}-${f.column ?? ""}`} className="flex items-center justify-between gap-3 py-1">
                    <dt className="min-w-0 text-[13px] text-ink-2">
                      <span className="num text-ink-3">{f.report} · line {f.no}{f.column ? ` ${f.column}` : ""}</span>
                      <span className="block">{f.label}</span>
                    </dt>
                    <dd>
                      <CopyValue value={f.value} label={`${f.report} line ${f.no}${f.column ? ` ${f.column}` : ""}`} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

type Entry = { id: string; type: Parameters<typeof label>[0]; happenedAt: Date; proofGallons: number; note: string | null; fromHolder: string | null; toHolder: string | null };

const amount = (v: number, unit: Unit) => (unit === "usd" ? money(Math.round(v * 100)) : `${pg(v, unit === "lb" || unit === "gal" ? 0 : 2)} ${{ pg: "PG", wg: "WG", lb: "lb", gal: "gal" }[unit]}`);

/** Says who has checked which entries feed which line. It only changes when a real reviewer signs off (D-005). */
function ReviewNote() {
  if (MAPPING.reviewedBy) return <p className="rounded-[14px] bg-good/10 px-5 py-3.5 text-sm text-ink-2">Report lines reviewed by {MAPPING.reviewedBy}.</p>;
  return (
    <div className="rounded-[14px] bg-spirit/12 px-5 py-3.5 text-sm text-ink-2 ring-1 ring-spirit/30">
      <b className="font-semibold text-ink">Expert review pending.</b> The lines and wording are the ones printed on the current TTB forms. A distilled spirits compliance expert hasn&apos;t checked yet
      which entries go on which line, so check these numbers with yours before you file.
    </div>
  );
}

/** A report in the parts of the printed form. Lines with nothing on them fold away. */
function Parts({ report, find, names }: { report: Report; find: (ids: string[]) => Entry[]; names: Map<string, string> }) {
  return (
    <>
      {report.parts.map((part) => {
        const lines = report.lines.filter((l) => l.part === part.id);
        const shown = lines.filter((l) => l.value !== 0 || l.cells || l.flag || l.total);
        const empty = lines.filter((l) => !shown.includes(l));
        return (
          <div key={part.id} className="border-t border-line first:border-t-0">
            {report.parts.length > 1 && <h3 className="px-5 pt-4 pb-1 text-[13px] font-semibold text-ink-2">{part.title}</h3>}
            <ol>
              {shown.map((l) => (
                <Line key={l.no} line={l} events={find(l.eventIds)} names={names} />
              ))}
            </ol>
            {empty.length > 0 && (
              <details className="border-t border-line px-5 py-2.5 text-xs text-ink-3">
                <summary className="cursor-pointer">
                  {empty.length} line{empty.length === 1 ? "" : "s"} with nothing to report
                </summary>
                <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  {empty.map((l) => (
                    <li key={l.no}>
                      <span className="num mr-2">{l.no}</span>
                      {l.label}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        );
      })}
      {report.working.length > 0 && (
        <details className="border-t border-line bg-sunk/40 px-5 py-3 text-sm">
          <summary className="cursor-pointer font-medium text-ink-2">{report.id === "5000.24" ? "What the tax is worked out from" : "How the account moved"}</summary>
          <dl className="mt-2 space-y-1">
            {report.working.map((w) => (
              <div key={w.label} className="flex justify-between gap-3 text-ink-2">
                <dt>{w.label}</dt>
                <dd className="num">{pg(w.value)} PG</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  );
}

function Line({ line, events, names }: { line: ReportLine; events: Entry[]; names: Map<string, string> }) {
  const value = amount(line.value, line.unit);
  const row = (
    <span className={`flex items-baseline gap-3 px-5 py-2.5 ${line.total ? "font-semibold" : ""}`}>
      <span className="num w-9 shrink-0 text-xs text-ink-3">{line.no}</span>
      <span className="min-w-0 flex-1">
        {line.label}
        {line.formula && <span className="ml-2 text-xs font-normal text-ink-3">{line.formula}</span>}
        {line.cells && (
          <span className="mt-0.5 block text-xs font-normal text-ink-3">
            {line.cells.map((c) => (
              <span key={c.id} className="mr-3 inline-block">
                ({c.id}) {c.label} <span className="num">{amount(c.value, c.unit)}</span>
              </span>
            ))}
          </span>
        )}
        {line.flag && <span className="mt-0.5 block text-xs font-medium text-warn">{line.flag}</span>}
      </span>
      <span className="num shrink-0">{value}</span>
    </span>
  );
  return (
    <li className={`border-t border-line first:border-t-0 ${line.flag ? "bg-warn/5" : ""}`}>
      {events.length ? (
        <details className="group">
          <summary className="cursor-pointer list-none hover:bg-sunk/60 [&::-webkit-details-marker]:hidden">
            {row}
          </summary>
          <ul className="bg-sunk/60 px-5 py-2 pl-[68px] text-[13px] print:hidden">
            {events.slice(0, 40).map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-1">
                <span className="min-w-0 text-ink-2">
                  <span className="text-ink-3">{time(e.happenedAt)}</span> · {label(e.type)}
                  {e.fromHolder || e.toHolder ? <span className="text-ink-3"> · {[e.fromHolder && names.get(e.fromHolder), e.toHolder && names.get(e.toHolder)].filter(Boolean).join(" → ")}</span> : null}
                  {e.note && <span className="block text-xs text-ink-3">{e.note}</span>}
                </span>
                <span className="num shrink-0">{pg(e.proofGallons)}</span>
              </li>
            ))}
            {events.length > 40 && <li className="py-1 text-ink-3">and {events.length - 40} more in the ledger</li>}
          </ul>
        </details>
      ) : (
        row
      )}
    </li>
  );
}
