import { wire } from "@/wiring";
import { Barrel, Bottle, Calendar, Check, Chevron, Doc, Lock, Mark, Reconcile, Still, Taxpaid } from "./icons";

/*
  A static rendering of the agent inbox, the app's core screen, with the sample
  distillery's November. Nothing here is interactive: it is a picture of the
  product built from live HTML, so it stays sharp and matches the app's tokens.
*/

const ACCOUNTS = [
  { name: "Production", icon: Still, pg: "186.40", form: "5110.40" },
  { name: "Storage", icon: Barrel, pg: "18,418.30", form: "5110.11" },
  { name: "Processing", icon: Bottle, pg: "1,204.66", form: "5110.28" },
] as const;

const REGAUGE = [
  { barrel: "214", loss: 4.4 },
  { barrel: "215", loss: 4.8 },
  { barrel: "216", loss: 4.4 },
  { barrel: "217", loss: 5.0 },
  { barrel: "218", loss: 9.0 },
  { barrel: "219", loss: 4.1 },
  { barrel: "220", loss: 4.6 },
] as const;

const REPORTS = [
  { form: "5110.40", name: "Production account", state: "Draft ready", ok: true },
  { form: "5110.11", name: "Storage account", state: "Waiting on Warehouse", ok: false },
  { form: "5110.28", name: "Processing account", state: "Waiting on Reconciler", ok: false },
  { form: "5000.24", name: "Excise return", state: "Waiting on Reconciler", ok: false },
] as const;

function Agent({ icon: Icon, name }: { icon: typeof Reconcile; name: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-2">
      <span className="grid size-6 place-items-center rounded-md bg-sunk text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)]">
        <Icon size={13} />
      </span>
      {name}
    </span>
  );
}

function Tag({ tone, children }: { tone: "exc" | "flag" | "draft"; children: React.ReactNode }) {
  const cls = {
    exc: "bg-spirit/20 text-warn",
    flag: "bg-accent/10 text-accent-2",
    draft: "bg-sunk text-ink-3",
  }[tone];
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{children}</span>;
}

function Actions() {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-medium text-white shadow-copper">
        <Check size={12} /> Approve
      </span>
      <span className="inline-flex h-9 items-center rounded-full bg-card px-4 text-[13px] font-medium text-ink shadow-lift">Edit</span>
      <span className="inline-flex h-9 items-center px-2 text-[13px] text-ink-3">Reject</span>
      <span className="ml-auto hidden text-xs text-ink-3 sm:inline">Nothing is posted until you approve.</span>
    </div>
  );
}

function Slip({ exception, children }: { exception?: boolean; children: React.ReactNode }) {
  return (
    <div className={`relative rounded-xl bg-card p-4 shadow-lift sm:p-5 ${exception ? "before:absolute before:top-5 before:bottom-5 before:left-0 before:w-[3px] before:rounded-r before:bg-warn" : ""}`}>
      {children}
    </div>
  );
}

export function ProductPreview() {
  const { appName } = wire();
  const max = 10;

  return (
    <div
      role="img"
      aria-label={`${appName} agent inbox for November at a sample distillery: the Production, Storage and Processing balances in proof gallons, the taxpaid removals for the excise return, and four drafts from the Reconciler, Capture, Warehouse and Close agents, each waiting for the owner to approve, edit or reject it.`}
      className="overflow-hidden rounded-[22px] bg-paper text-left shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_40px_80px_-30px_rgba(0,0,0,0.65),0_20px_40px_-20px_rgba(184,77,28,0.35)] select-none"
    >
      {/* App bar */}
      <div className="flex h-12 items-center gap-3 border-b border-line bg-paper px-4 sm:px-5">
        <Mark size={20} />
        <span className="text-sm font-semibold text-ink">{appName}</span>
        <span className="ml-2 hidden rounded-lg bg-sunk p-0.5 text-xs sm:flex">
          <span className="rounded-md bg-card px-2.5 py-1 font-medium text-ink shadow-lift">Owner</span>
          <span className="px-2.5 py-1 text-ink-3">Bookkeeper</span>
        </span>
        <span className="ml-auto text-[11px] text-ink-3">Sample distillery</span>
      </div>

      <div className="space-y-4 p-4 sm:space-y-5 sm:p-6 lg:p-8">
        {/* Month header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="font-serif text-xl font-semibold tracking-tight text-ink sm:text-[28px] sm:leading-tight">November at Sample Distilling Co.</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2">
              <span>Monthly TTB filer</span>
              <span className="hidden sm:inline">Tasting room, own shop, distributors</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-warn/10 px-2 py-0.5 text-xs font-medium text-warn">
                <span className="size-1.5 rounded-full bg-warn" />
                Exceptions
              </span>
            </div>
          </div>
          <div className="hidden items-center gap-3 rounded-xl bg-card px-4 py-2.5 shadow-lift sm:flex">
            <span className="num text-3xl font-medium text-warn">8</span>
            <span className="text-[13px] leading-tight">
              <b className="block font-semibold text-ink">days until Dec 15</b>
              <span className="text-xs text-ink-3">Reports and excise due</span>
            </span>
          </div>
        </div>

        {/* The three accounts and the exit */}
        <div className="grid grid-cols-2 overflow-hidden rounded-xl bg-card shadow-lift lg:grid-cols-[1fr_1fr_1fr_1.25fr]">
          {ACCOUNTS.map(({ name, icon: Icon, pg, form }, i) => (
            <div key={name} className={`border-line p-3.5 sm:p-4 ${i % 2 === 0 ? "border-r" : ""} ${i < 2 ? "border-b lg:border-b-0" : ""} lg:border-r`}>
              <div className="flex items-center gap-1.5 text-ink-3">
                <Icon size={14} />
                <span className="lbl">{name}</span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className="num text-lg text-ink sm:text-[22px]">{pg}</span>
                <span className="text-[11px] text-ink-3">PG</span>
              </div>
              <div className="mt-1 text-[11px] text-ink-3">
                <span className="num text-ink-2">{form}</span> end of month
              </div>
            </div>
          ))}
          <div className="bg-accent/[0.07] p-3.5 sm:p-4">
            <div className="flex items-center gap-1.5 text-accent-2">
              <Taxpaid size={14} />
              <span className="lbl text-accent-2">Removed taxpaid</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-1">
              <span className="num text-lg text-accent sm:text-[22px]">812.40</span>
              <span className="text-[11px] text-ink-3">PG</span>
            </div>
            <div className="mt-1 text-[11px] text-ink-3">
              <span className="num text-ink-2">5000.24</span> <span className="num">$2,193.48</span> at $2.70
            </div>
          </div>
        </div>

        {/* The rule */}
        <div className="flex items-start gap-2.5 rounded-xl bg-sunk px-4 py-3 text-[13px] text-ink-2">
          <Lock size={16} className="mt-px shrink-0 text-accent" />
          <span>
            <b className="font-semibold text-ink">Agents never file, pay or send.</b> They write drafts. You approve each one, and you file in Pay.gov.
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          {/* Inbox */}
          <div className="min-w-0">
            <div className="mb-3 flex items-baseline justify-between">
              <span className="font-serif text-lg font-semibold text-ink">Agent inbox</span>
              <span className="text-xs text-ink-3">4 waiting</span>
            </div>
            <div className="space-y-3">
              <Slip exception>
                <div className="flex items-center gap-2.5">
                  <Agent icon={Reconcile} name="Reconciler" />
                  <Tag tone="exc">Exception</Tag>
                  <span className="ml-auto hidden text-xs text-ink-3 sm:inline">Dec 7, 6:40 am</span>
                </div>
                <div className="mt-3 text-[15px] leading-snug font-semibold text-ink sm:text-base">
                  Tasting room sold 14 bottles of Barrel Select on Square; case goods show 12 removed
                </div>
                <p className="mt-1.5 hidden max-w-[60ch] text-[13px] leading-relaxed text-ink-2 sm:block">
                  Your own shop matches, 9 and 9. On Nov 21, the Saturday tour, Square rang 3 bottles while the case goods log shows 1 pulled.
                </p>
                <div className="mt-3 hidden flex-wrap items-center gap-1.5 text-[11px] text-ink-3 sm:flex">
                  <span>Source</span>
                  {["square-sales-nov.csv", "shop-orders-nov.csv", "Case goods log"].map((f) => (
                    <span key={f} className="num rounded bg-sunk px-1.5 py-0.5 text-ink-2">
                      {f}
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-1.5 text-xs text-ink-2">
                  <Chevron size={11} /> Rows used (6)
                </div>
                <div className="mt-3 rounded-lg bg-sunk p-3 sm:p-3.5">
                  <div className="lbl">Proposed change</div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink">
                    Record 2 bottles of Barrel Select (92 proof) removed taxpaid from processing on Nov 21: <span className="num">0.36</span> PG. November
                    excise rises <span className="num">$0.97</span>.
                  </p>
                </div>
                <Actions />
              </Slip>

              <div className="hidden sm:block">
                <Slip exception>
                  <div className="flex items-center gap-2.5">
                    <Agent icon={Barrel} name="Warehouse" />
                    <Tag tone="exc">Exception</Tag>
                    <span className="ml-auto text-xs text-ink-3">Dec 7, 7:05 am</span>
                  </div>
                  <div className="mt-3 text-base leading-snug font-semibold text-ink">Barrel 218 lost 9% on regauge, twice the average for its age</div>
                  <div className="mt-3 grid items-end gap-4 sm:grid-cols-[auto_1fr]">
                    <div className="max-w-[150px]">
                      <div className="num text-2xl text-warn">2.0×</div>
                      <div className="text-[11px] leading-snug text-ink-3">Barrel 218&apos;s loss against barrels filled the same week</div>
                    </div>
                    <div className="relative flex h-[84px] items-end gap-2 pb-5">
                      <div className="absolute inset-x-0 border-t border-dashed border-ink-4" style={{ bottom: `${(4.5 / max) * 60 + 20}px` }}>
                        <span className="absolute -top-4 right-0 text-[10px] text-ink-3">avg 4.5%</span>
                      </div>
                      {REGAUGE.map((b) => (
                        <div key={b.barrel} className="relative flex flex-1 flex-col items-center justify-end">
                          <span className={`w-full max-w-7 rounded-t ${b.barrel === "218" ? "bg-warn" : "bg-sunk-2"}`} style={{ height: `${(b.loss / max) * 60}px` }} />
                          <span className={`num absolute -bottom-5 text-[10px] ${b.barrel === "218" ? "font-semibold text-ink" : "text-ink-3"}`}>{b.barrel}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <Actions />
                </Slip>
              </div>

              {[
                { icon: Doc, name: "Capture", tone: "draft" as const, tag: "Draft", title: "Grain invoice turned into a receipt, 2 lines to check" },
                { icon: Calendar, name: "Close", tone: "flag" as const, tag: "1 line flagged", title: "5110.11 storage report draft ready, one line flagged" },
              ].map((s) => (
                <div key={s.name} className="flex flex-col gap-2 rounded-xl bg-card px-4 py-3.5 shadow-lift sm:flex-row sm:items-center sm:gap-3 sm:px-5">
                  <div className="flex shrink-0 items-center gap-2.5">
                    <Agent icon={s.icon} name={s.name} />
                    <Tag tone={s.tone}>{s.tag}</Tag>
                  </div>
                  <span className="min-w-0 text-sm font-medium text-ink sm:truncate">{s.title}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Reports */}
          <div className="hidden lg:block">
            <div className="mb-3 flex items-baseline justify-between">
              <span className="font-serif text-lg font-semibold text-ink">November reports</span>
              <span className="text-xs text-ink-3">due Dec 15</span>
            </div>
            <ul className="divide-y divide-line overflow-hidden rounded-xl bg-card shadow-lift">
              {REPORTS.map((r) => (
                <li key={r.form} className="px-4 py-3">
                  <div className="num text-[13px] text-ink">{r.form}</div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-ink-3">{r.name}</span>
                    <span className={`inline-flex items-center gap-1 font-medium ${r.ok ? "text-good" : "text-warn"}`}>
                      <span className={`size-1.5 rounded-full ${r.ok ? "bg-good" : "bg-warn"}`} />
                      {r.ok ? r.state : "Waiting"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-ink-3">
              Every approval is kept with the rows it used. Any entry can be reversed by the person who approved it, and the reversal is recorded too.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
