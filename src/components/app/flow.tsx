import type { Balances } from "@/core/ledger/model";
import { pg } from "./fields";
import { Vessel } from "./vessel";

/** The signature strip: spirit moving through the three TTB accounts, then out with tax paid. Each account shows its share of what is on hand as a gauge. */
export function AccountFlow({ balances, taxpaid, excise, ytd }: { balances: Balances; taxpaid: number; excise: string; ytd: number }) {
  const cells = [
    { name: "Production", form: "5110.40", v: balances.production },
    { name: "Storage", form: "5110.11", v: balances.storage },
    { name: "Processing", form: "5110.28", v: balances.processing },
  ];
  const most = Math.max(...cells.map((c) => c.v), 1);
  return (
    <div className="grid overflow-hidden rounded-[18px] bg-card shadow-lift sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.15fr)]">
      {cells.map((c, n) => (
        <div
          key={c.name}
          className={`rise relative flex items-end justify-between gap-3 px-5 py-4 ${n > 0 ? "border-t border-line sm:border-t-0 sm:border-l" : ""} ${n === 2 ? "sm:border-t lg:border-t-0" : ""}`}
          style={{ animationDelay: `${n * 60}ms` }}
        >
          <div className="min-w-0">
            <p className="lbl">
              {c.name} <span className="text-ink-4">· {c.form}</span>
            </p>
            <p className="mt-2 flex items-baseline gap-1.5">
              <span className="num text-[28px] leading-none font-semibold tracking-[-0.035em]">{pg(c.v)}</span>
              <span className="text-xs font-medium text-ink-3">PG</span>
            </p>
            <p className="mt-1.5 text-xs text-ink-3">on hand</p>
          </div>
          <Vessel fill={c.v / most} className="h-16 w-4" />
        </div>
      ))}
      <div className="rise relative border-t border-line bg-char px-5 py-4 text-paper sm:border-l lg:border-t-0" style={{ animationDelay: "180ms" }}>
        <p className="lbl text-paper/60">
          Removed taxpaid this month <span className="text-paper/40">· 5000.24</span>
        </p>
        <p className="mt-2 flex items-baseline gap-1.5">
          <span className="num text-[28px] leading-none font-semibold tracking-[-0.035em] text-spirit">{pg(taxpaid)}</span>
          <span className="text-xs font-medium text-paper/60">PG</span>
          <span className="ml-auto text-sm text-paper/80">
            excise <span className="num font-semibold text-paper">{excise}</span>
          </span>
        </p>
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-spirit" style={{ width: `${Math.max(1.5, Math.min(100, ytd / 1000))}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-paper/55">
            <span className="num">{pg(ytd, 0)}</span> of 100,000 PG at the reduced rate this year
          </p>
        </div>
      </div>
    </div>
  );
}
