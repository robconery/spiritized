import type { Balances } from "@/core/ledger/model";
import { pg } from "./fields";

/** The signature strip: spirit moving through the three TTB accounts, then out with tax paid. */
export function AccountFlow({ balances, taxpaid, excise, ytd }: { balances: Balances; taxpaid: number; excise: string; ytd: number }) {
  const cells = [
    { name: "Production", form: "5110.40", v: balances.production },
    { name: "Storage", form: "5110.11", v: balances.storage },
    { name: "Processing", form: "5110.28", v: balances.processing },
  ];
  return (
    <div className="grid overflow-hidden rounded-[14px] bg-card shadow-lift sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.1fr)]">
      {cells.map((c, n) => (
        <div key={c.name} className={`relative px-5 py-4 ${n > 0 ? "border-t border-line sm:border-t-0 sm:border-l" : ""} ${n === 2 ? "sm:border-t lg:border-t-0" : ""}`}>
          <p className="lbl">{c.name}</p>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="num text-2xl font-semibold tracking-[-0.03em]">{pg(c.v)}</span>
            <span className="text-xs font-medium text-ink-3">PG on hand</span>
          </p>
          <p className="num mt-1 text-xs text-ink-3">{c.form}</p>
        </div>
      ))}
      <div className="border-t border-line bg-accent/[0.07] px-5 py-4 sm:border-l lg:border-t-0">
        <p className="lbl text-accent-2">Removed taxpaid this month</p>
        <p className="mt-2 flex items-baseline gap-1.5">
          <span className="num text-2xl font-semibold tracking-[-0.03em] text-accent-2">{pg(taxpaid)}</span>
          <span className="text-xs font-medium text-ink-3">PG</span>
        </p>
        <p className="mt-1 text-xs text-ink-3">
          <span className="num">5000.24</span> · excise <span className="num font-medium text-ink-2">{excise}</span> · <span className="num">{pg(ytd, 0)}</span> of 100,000 PG at the reduced rate this year
        </p>
      </div>
    </div>
  );
}
