import Link from "next/link";
import { DraftCard } from "@/components/app/draft-card";
import { PageHead, pg, time } from "@/components/app/fields";
import { AccountFlow } from "@/components/app/flow";
import { AGENTS, describe, workingMonth } from "@/core/agents/model";
import { statusOf } from "@/core/close/model";
import { balances, daysUntilDue, dueDate, monthLabel } from "@/core/ledger/model";
import { money } from "@/core/plant/model";
import { monthReports } from "@/core/reports/model";
import { requireMember } from "../lib/company";
import { loadCompany } from "../lib/load";
import { approveDraftAction, editDraftAction, rejectDraftAction, runAgentsAction } from "./actions";

export const metadata = { title: "Inbox" };

export default async function Inbox({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const m = await requireMember();
  const i = await loadCompany(m);
  const { denied } = await searchParams;
  const facility = m.facility;
  const month = facility ? workingMonth(i.events, i.periods, facility.id, i.now) : null;
  const status = facility && month ? statusOf(i.periods, facility.id, month) : "open";
  const facEvents = facility ? i.events.filter((e) => e.facilityId === facility.id) : [];
  const reports = facility && month ? monthReports(i.events, facility.id, month) : null;
  const ytd = reports ? (reports.reports.find((r) => r.id === "5000.24")?.lines[1]?.value ?? 0) + reports.taxpaidPg : 0;
  const pending = i.drafts.filter((d) => d.status === "pending").sort((a, b) => order(a.agent) - order(b.agent));
  const decided = i.drafts.filter((d) => d.status === "approved" || d.status === "rejected").slice(0, 6);
  const days = month ? daysUntilDue(month, i.now) : 0;
  const facName = (id: string) => (m.plant.facilities.length > 1 ? (m.plant.facilities.find((f) => f.id === id)?.name ?? null) : null);
  const readyNow = status === "ready";

  return (
    <div>
      {denied && <p className="mb-4 rounded-lg bg-warn/10 px-3 py-2 text-sm text-warn">Your role can&apos;t open that page. Ask an owner if you need it.</p>}
      <PageHead
        title={month ? `${monthLabel(month)} close` : "Inbox"}
        sub={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {facility && <span>{facility.name}</span>}
            {facility?.registry && <span className="num text-ink-3">{facility.registry}</span>}
            <span className="text-ink-3">
              {pending.length} draft{pending.length === 1 ? "" : "s"} waiting
            </span>
          </span>
        }
      >
        {month && (
          <div className="flex items-center gap-3 rounded-[18px] bg-card py-2.5 pr-5 pl-2.5 shadow-lift">
            <span
              className={`num grid size-12 place-items-center rounded-[13px] text-[26px] leading-none font-semibold tracking-[-0.04em] ${days < 0 ? "bg-bad/10 text-bad" : days <= 7 ? "bg-spirit/20 text-warn" : "bg-sunk text-ink"}`}
            >
              {Math.abs(days)}
            </span>
            <span>
              <b className="block text-sm font-semibold">{days < 0 ? `day${days === -1 ? "" : "s"} past due` : `day${days === 1 ? "" : "s"} until reports are due`}</b>
              <span className="text-xs text-ink-3">TTB due {dueDate(month).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}</span>
            </span>
          </div>
        )}
      </PageHead>

      {reports && (
        <div className="mt-6">
          <AccountFlow balances={balances(facEvents)} taxpaid={reports.taxpaidPg} excise={money(Math.round(reports.exciseDue * 100))} ytd={ytd} />
        </div>
      )}



      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="drafts">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id="drafts" className="font-serif text-xl font-semibold">
              Drafts to approve
            </h2>
            <form action={runAgentsAction}>
              <button className="text-sm font-medium text-accent hover:text-accent-2">Ask the agents to look again</button>
            </form>
          </div>
          {readyNow && month && (
            <div className="card mb-4 flex flex-wrap items-center gap-5 p-6">
              <span className="stamp stamp-land border-good text-good">
                Ready to close
                <small className="block text-[10px] font-medium tracking-normal normal-case opacity-80">{monthLabel(month)}</small>
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-serif text-lg font-semibold">The month is ready. Close it to lock the entries and make the filing packet.</p>
                <p className="mt-1 text-sm text-ink-2">The four report drafts are attached. Excise for the month: {money(Math.round((reports?.exciseDue ?? 0) * 100))}.</p>
              </div>
              {m.can("close") && (
                <Link href={`/app/close/${month}`} className="btn-primary">
                  Review and close
                </Link>
              )}
            </div>
          )}
          {pending.length ? (
            <div className="space-y-4">
              {pending.map((d) => (
                <DraftCard
                  key={d.id}
                  id={d.id}
                  agent={d.agent}
                  view={describe(d, i)}
                  facility={facName(d.facilityId)}
                  edited={d.editedBy}
                  canApprove={m.can("approve") && (d.agent !== "close" || m.can("close"))}
                  approve={approveDraftAction}
                  reject={rejectDraftAction}
                  edit={editDraftAction}
                />
              ))}
            </div>
          ) : !readyNow ? (
            <div className="card rise flex flex-col items-center px-6 py-12 text-center">
              <span className="stamp stamp-land border-good text-lg text-good">All clear</span>
              <p className="mt-6 font-serif text-2xl font-semibold tracking-[-0.015em]">Nothing waiting for you.</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">
                Every draft is decided. The only ones still working are the angels, taking their share from the rickhouse. The agents look again after every entry.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <Link href="/app/floor" className="btn-secondary">
                  Log work on the floor
                </Link>
                <Link href="/app/inputs" className="btn-ghost">
                  Import sales or an invoice
                </Link>
              </div>
            </div>
          ) : null}
        </section>

        <aside className="space-y-6">
          {month && reports && facility && (
            <section className="card p-5" aria-labelledby="reports-h">
              <h2 id="reports-h" className="font-serif text-base font-semibold">
                {monthLabel(month)} reports
              </h2>
              <ul className="mt-3 divide-y divide-line text-sm">
                {reports.reports.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span>
                      <span className="num text-ink-3">{r.id}</span> {r.title}
                    </span>
                    <span className={`text-xs font-medium ${readyNow || status === "closed" || status === "filed" ? "text-good" : r.balanced ? "text-ink-3" : "text-bad"}`}>
                      {status === "filed" ? "Filed" : status === "closed" ? "Closed" : readyNow ? "Attached" : r.balanced ? "Drafting" : "Off"}
                    </span>
                  </li>
                ))}
              </ul>
              {m.can("close") && (
                <Link href={`/app/close/${month}`} className="btn-secondary mt-3 w-full">
                  Open the drafts
                </Link>
              )}
            </section>
          )}
          <section className="card p-5" aria-labelledby="agents-h">
            <h2 id="agents-h" className="font-serif text-base font-semibold">
              The agents
            </h2>
            <p className="mt-1 text-[13px] text-ink-3">They write drafts. They never file, pay or send.</p>
            <ul className="mt-3 space-y-3 text-sm">
              {Object.entries(AGENTS).map(([k, a]) => (
                <li key={k}>
                  <b className="font-semibold">{a.name}</b> <span className="text-ink-2">{a.does}</span>
                </li>
              ))}
            </ul>
            {m.can("approve") && (
              <Link href="/app/inputs" className="mt-4 inline-block text-sm font-medium text-accent hover:text-accent-2">
                Import sales or add a supplier invoice
              </Link>
            )}
          </section>
          {decided.length > 0 && (
            <section className="p-1" aria-labelledby="done-h">
              <h2 id="done-h" className="lbl">
                Recently decided
              </h2>
              <ul className="mt-2 space-y-2 text-[13px]">
                {decided.map((d) => (
                  <li key={d.id} className="flex justify-between gap-3">
                    <span className="truncate text-ink-2">
                      {AGENTS[d.agent].name}: {d.status === "approved" ? "approved" : "sent back"} by {d.decidedBy}
                    </span>
                    <span className="shrink-0 text-ink-3">{d.decidedAt ? time(d.decidedAt) : ""}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {reports && <p className="px-1 text-xs text-ink-3">Totals are in proof gallons, computed from {pg(facEvents.length, 0)} ledger entries.</p>}
        </aside>
      </div>
    </div>
  );
}

function order(agent: string) {
  return ["reconciler", "capture", "warehouse", "close"].indexOf(agent);
}
