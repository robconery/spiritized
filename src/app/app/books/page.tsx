import { PageHead } from "@/components/app/fields";
import { workingMonth } from "@/core/agents/model";
import { statusOf } from "@/core/close/model";
import { daysUntilDue, monthLabel } from "@/core/ledger/model";
import { money } from "@/core/plant/model";
import { monthReports } from "@/core/reports/model";
import { ROLES } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { requireMember } from "../../lib/company";
import { switchCompanyAction } from "../actions";

export const metadata = { title: "All companies" };

export default async function Books() {
  const m = await requireMember();
  const app = wire();
  const now = app.now();
  const rows = await Promise.all(
    m.companies.map(async ({ org, role }) => {
      const [plant, events, drafts, periods] = await Promise.all([app.plantReader.forOrg(org.id), app.ledgerReader.forOrg(org.id), app.draftReader.forOrg(org.id), app.periodReader.forOrg(org.id)]);
      const facility = plant.facilities.find((f) => f.kind === "dsp") ?? plant.facilities[0];
      const month = facility ? workingMonth(events, periods, facility.id, now) : null;
      const status = facility && month ? statusOf(periods, facility.id, month) : "open";
      const excise = facility && month ? monthReports(events, facility.id, month).exciseDue : 0;
      return { org, role, facility, month, status, excise, waiting: drafts.filter((d) => d.status === "pending").length, days: month ? daysUntilDue(month, now) : null };
    }),
  );

  return (
    <div>
      <PageHead title="All companies" sub="Every company you keep the books for, and where each month stands." />
      <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <li key={r.org.id} className={`rounded-[14px] bg-card p-5 shadow-lift ${r.org.id === m.org.id ? "ring-2 ring-accent/40" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-serif text-lg font-semibold">{r.org.name}</p>
                <p className="text-xs text-ink-3">
                  {ROLES[r.role].name}
                  {r.facility && ` · ${r.facility.name}`}
                </p>
              </div>
              {r.org.sample && <span className="shrink-0 rounded-full border border-dashed border-line-2 px-2 py-0.5 text-[11px] text-ink-3">Sample</span>}
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs text-ink-3">Month</dt>
                <dd className="font-medium">{r.month ? monthLabel(r.month, "short") : "None"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-3">Drafts</dt>
                <dd className={`num font-medium ${r.waiting ? "text-accent" : ""}`}>{r.waiting}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-3">Excise</dt>
                <dd className="num font-medium">{money(Math.round(r.excise * 100))}</dd>
              </div>
            </dl>
            <p className={`mt-3 text-xs ${r.days !== null && r.days < 0 ? "text-bad" : "text-ink-3"}`}>
              {r.status === "ready" ? "Ready to close. " : ""}
              {r.days === null ? "" : r.days < 0 ? `${-r.days} days past due` : `${r.days} days until reports are due`}
            </p>
            <form action={switchCompanyAction} className="mt-4">
              <input type="hidden" name="orgId" value={r.org.id} />
              <button className={r.org.id === m.org.id ? "btn-secondary w-full" : "btn-primary w-full"}>{r.org.id === m.org.id ? "Open the inbox" : `Switch to ${r.org.name}`}</button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
