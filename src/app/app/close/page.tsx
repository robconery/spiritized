import Link from "next/link";
import { Empty, PageHead, pg } from "@/components/app/fields";
import { statusOf, type PeriodStatus } from "@/core/close/model";
import { dueDate, monthLabel, monthOf } from "@/core/ledger/model";
import { money } from "@/core/plant/model";
import { monthReports } from "@/core/reports/model";
import { requirePermission } from "../../lib/company";
import { loadCompany } from "../../lib/load";

export const metadata = { title: "Month close" };

const CHIP: Record<PeriodStatus, string> = {
  open: "bg-sunk text-ink-2",
  ready: "bg-accent/12 text-accent",
  closed: "bg-slate/12 text-slate",
  filed: "bg-good/12 text-good",
};
const WORD: Record<PeriodStatus, string> = { open: "Open", ready: "Ready to close", closed: "Closed, not filed", filed: "Filed" };

export default async function CloseList() {
  const m = await requirePermission("close");
  const i = await loadCompany(m);
  const facility = m.facility;
  if (!facility) return <Empty title="Add a facility first">Month close runs per facility. Add one in Setup.</Empty>;

  const current = monthOf(i.now);
  const months = [...new Set([...i.events.filter((e) => e.facilityId === facility.id).map((e) => monthOf(e.happenedAt)), current])].sort().reverse();

  return (
    <div>
      <PageHead title="Month close" sub={<span>{facility.name} · TTB reports are due the 15th of the next month</span>} />
      <div className="mt-6 overflow-hidden rounded-[14px] bg-card shadow-lift">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-ink-3">
              <th scope="col" className="px-5 py-3 font-medium">Month</th>
              <th scope="col" className="px-3 py-3 font-medium">Status</th>
              <th scope="col" className="hidden px-3 py-3 text-right font-medium sm:table-cell">Removed taxpaid</th>
              <th scope="col" className="px-3 py-3 text-right font-medium">Excise</th>
              <th scope="col" className="hidden px-5 py-3 font-medium md:table-cell">Due or filed</th>
            </tr>
          </thead>
          <tbody>
            {months.map((month) => {
              const s = statusOf(i.periods, facility.id, month);
              const p = i.periods.find((x) => x.facilityId === facility.id && x.month === month);
              const r = monthReports(i.events, facility.id, month);
              const running = month === current;
              return (
                <tr key={month} className="border-t border-line first:border-t-0 hover:bg-sunk/60">
                  <td className="px-5 py-3">
                    <Link href={`/app/close/${month}`} className="font-semibold hover:text-accent">
                      {monthLabel(month)}
                    </Link>
                    {running && <span className="ml-2 text-xs text-ink-3">this month</span>}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${CHIP[s]}`}>{running && s === "open" ? "In progress" : WORD[s]}</span>
                  </td>
                  <td className="num hidden px-3 py-3 text-right sm:table-cell">{pg(r.taxpaidPg)} PG</td>
                  <td className="num px-3 py-3 text-right">{money(Math.round(r.exciseDue * 100))}</td>
                  <td className="hidden px-5 py-3 text-ink-2 md:table-cell">
                    {s === "filed" && p?.filedAt
                      ? `Filed ${p.filedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Pacific/Honolulu" })} · ${p.confirmation ?? ""}`
                      : dueDate(month).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
