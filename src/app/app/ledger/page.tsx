import Link from "next/link";
import { PageHead } from "@/components/app/fields";
import { History } from "@/components/app/history";
import { holderNames } from "@/core/agents/model";
import { EVENT_TYPES, label, monthLabel, monthOf, reversedIds } from "@/core/ledger/model";
import { requireMember } from "../../lib/company";
import { loadCompany } from "../../lib/load";

export const metadata = { title: "Ledger" };

export default async function Ledger({ searchParams }: { searchParams: Promise<{ month?: string; type?: string }> }) {
  const m = await requireMember();
  const i = await loadCompany(m);
  const sp = await searchParams;
  const facility = m.facility;
  const mine = i.events.filter((e) => e.facilityId === facility?.id);
  const months = [...new Set(mine.map((e) => monthOf(e.happenedAt)))].sort().reverse();
  const month = sp.month && months.includes(sp.month) ? sp.month : (months[0] ?? monthOf(i.now));
  const type = EVENT_TYPES.includes(sp.type as (typeof EVENT_TYPES)[number]) ? sp.type : "";
  const shown = mine
    .filter((e) => monthOf(e.happenedAt) === month && (!type || e.type === type))
    .sort((a, b) => b.happenedAt.getTime() - a.happenedAt.getTime());
  const typesHere = [...new Set(mine.filter((e) => monthOf(e.happenedAt) === month).map((e) => e.type))];

  return (
    <div>
      <PageHead title="Ledger" sub={`Every entry at ${facility?.name ?? "your facility"}, who made it and when. Entries are never edited; an undo adds a reversing entry.`} />
      <form className="mt-6 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Month</span>
          <select name="month" defaultValue={month} className="field w-48">
            {months.map((x) => (
              <option key={x} value={x}>
                {monthLabel(x)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Kind of entry</span>
          <select name="type" defaultValue={type} className="field w-56">
            <option value="">All entries</option>
            {typesHere.map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
        <button className="btn-secondary">Show</button>
        {(sp.month || sp.type) && (
          <Link href="/app/ledger" className="btn-ghost">
            Clear
          </Link>
        )}
      </form>
      <div className="mt-5 rounded-[14px] bg-card px-5 py-3 shadow-lift">
        <p className="py-1 text-xs text-ink-3">
          {shown.length} entr{shown.length === 1 ? "y" : "ies"} in {monthLabel(month)}
        </p>
        <History events={shown} undone={reversedIds(i.events)} names={holderNames(m.plant)} canUndo={(e) => e.type !== "reversal" && (m.can("approve") || e.recordedBy === m.who.name)} />
      </div>
    </div>
  );
}
