import type { Metadata } from "next";
import Link from "next/link";
import { FOUNDING_FEATURES, FOUNDING_PLANS, FULL_FEATURES, FULL_PLANS } from "@/billing/plans";
import { Check, Chevron, Phone, Reconcile, Doc, Barrel, Calendar } from "@/components/site/icons";
import { StageArt, type Art } from "@/components/app/stage-art";
import { Vessel } from "@/components/app/vessel";
import { ProductPreview } from "@/components/site/product-preview";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { MAPPING } from "@/core/reports/model";
import { wire } from "@/wiring";

export function generateMetadata(): Metadata {
  const name = wire().appName;
  return {
    title: { absolute: `${name}: month-end for craft distilleries` },
    description: "Close your distillery's month in an afternoon, with TTB reports you can trace line by line. Agents draft the month; you approve each draft and file in Pay.gov.",
  };
}

const WRAP = "mx-auto max-w-6xl px-5 sm:px-8";

const PROCESS: { label: string; art: Art }[] = [
  { label: "Mash", art: "mash-tun" },
  { label: "Ferment", art: "fermenter" },
  { label: "Distill", art: "still" },
  { label: "Proof", art: "spirit-safe" },
  { label: "Age", art: "barrel" },
  { label: "Bottle", art: "bottle" },
];

const FORMS = [
  { form: "5110.40", name: "Production" },
  { form: "5110.11", name: "Storage" },
  { form: "5110.28", name: "Processing" },
  { form: "5000.24", name: "Excise return" },
] as const;

const STEPS = [
  {
    title: "Work is logged on the floor",
    body: "Your team logs still runs, barrel fills, regauges, dumps and bottling from a phone. Proof gallons are worked out on the entry.",
  },
  {
    title: "Agents draft the work",
    body: "Reconciler matches tasting-room sales to case goods. Capture turns invoices into receipts. Warehouse checks regauges. Close drafts the reports.",
  },
  {
    title: "You approve each draft",
    body: "Approve, edit or reject. Each draft shows the rows it used. Nothing posts until you approve it.",
  },
  {
    title: "The month is ready to close",
    body: "When the last draft clears, the checklist is done and the four report drafts are attached, every line opening its entries.",
  },
  {
    title: "You file in Pay.gov",
    body: "Copy each field from the filing packet into Pay.gov, then mark the month filed with your confirmation number.",
  },
] as const;

/** The feature list. A connection is only claimed once it is open to customers. */
const featuresWith = (open: { square: boolean; quickbooks: boolean }) => [
  {
    title: "Log work on the floor from your phone, with no signal.",
    body: "Scan a barrel to fill, regauge or dump it. Log a still run and its cuts. It saves as you type.",
  },
  {
    title: "Get proof gallons right every time.",
    body: "Enter wine gallons, proof and temperature; it applies the TTB gauging tables and keeps the inputs on every entry.",
  },
  {
    title: "See your TTB reports build themselves as you work.",
    body: "Production, storage, processing and excise drafts update with every entry. Every line opens its entries. A checklist tells you what's left before you can close.",
  },
  {
    title: "Know where every barrel is and how old it is.",
    body: "Fill date, entry proof, cooperage and rack location, a scan of its QR label away.",
  },
  {
    ...(open.quickbooks
      ? { title: "Stop retyping into QuickBooks.", body: "Invoices, receipts, cost of goods and excise accruals sync, and you see the state of each one." }
      : { title: "Know what each case costs you.", body: "Grain, barrels, labor and packaging follow the spirit into every bottle. The QuickBooks Online connection is built and opens once Intuit approves it." }),
  },
  {
    title: "Sell from one place.",
    body: open.square
      ? "Distributor orders, invoices, and tasting-room sales from Square depleting your case goods."
      : "Distributor orders keep their bottles by lot, and delivery writes the invoice. Tasting-room sales come in as a file today; the Square connection is built and not open yet.",
  },
  {
    title: "Switch without risk.",
    body: "I rebuild your last filed reports from your data first, and we cut over at a month boundary.",
  },
  {
    title: "Fix mistakes yourself.",
    body: "Any entry can be undone by the person who made it. No support ticket.",
  },
  {
    title: "Keep your data no matter what.",
    body: "Export everything any time. Twelve months of read access if you leave.",
  },
];

const FAQ = [
  {
    q: "Spirits are harder than beer. Will the gauging be right?",
    a: MAPPING.reviewedBy
      ? `It uses the TTB Gauging Manual tables and keeps every reading on the entry. ${MAPPING.reviewedBy} reviewed which entries go on which report line. You still review and file in Pay.gov.`
      : "It uses the TTB Gauging Manual tables and keeps every reading on the entry. A distilled spirits compliance expert still has to review which entries go on which report line, and every report says so until that is done. Check the numbers against yours before you file in Pay.gov.",
  },
  {
    q: "I have years of barrels in a spreadsheet. Do I retype them?",
    a: "No. The import reads your spreadsheet or your current system's export and brings in each barrel with its number, fill date and entry proof. You look at the rows it can't match, then post the rest.",
  },
  {
    q: "Do I have to switch everything at once?",
    a: "You cut over at a month boundary, after your last filed reports are reproduced. Your old system stays readable until its term ends.",
  },
  {
    q: "You're new. How do I get my records out?",
    a: "Export everything from your account page whenever you like: spreadsheets, and one file with every record as it is stored. After you cancel, you can still read and export for 12 months.",
  },
  {
    q: "Does it work in my state?",
    a: "The federal reports are the same in every state, and those are built. State reports aren't in Proofline yet. Everything you'd need to fill one in is in the ledger and the export.",
  },
] as const;

/** The small product fragment above each step of the month. */
function StepVisual({ index }: { index: number }) {
  if (index === 0)
    return (
      <div className="flex items-center gap-3 rounded-xl bg-sunk/70 px-3 py-2.5">
        <Phone size={16} className="shrink-0 text-ink-3" />
        <div className="min-w-0 text-xs">
          <div className="font-medium text-ink">Barrel 218, fill</div>
          <div className="num text-ink-3">53.0 WG at 120 = 63.60 PG</div>
        </div>
      </div>
    );
  if (index === 1)
    return (
      <div className="flex flex-wrap gap-1.5">
        {[
          { icon: Reconcile, name: "Reconciler" },
          { icon: Doc, name: "Capture" },
          { icon: Barrel, name: "Warehouse" },
          { icon: Calendar, name: "Close" },
        ].map(({ icon: Icon, name }) => (
          <span key={name} className="inline-flex items-center gap-1.5 rounded-full bg-char py-1 pr-2.5 pl-2 text-xs font-medium text-paper">
            <Icon size={12} />
            {name}
          </span>
        ))}
      </div>
    );
  if (index === 2)
    return (
      <div className="flex items-center gap-1.5">
        <span className="inline-flex h-8 items-center gap-1 rounded-full bg-accent px-3.5 text-xs font-medium text-white shadow-copper">
          <Check size={11} /> Approve
        </span>
        <span className="inline-flex h-8 items-center rounded-full bg-card px-3.5 text-xs font-medium text-ink shadow-lift">Edit</span>
      </div>
    );
  if (index === 3)
    return (
      <div className="flex h-10 items-center">
        <span className="stamp border-good text-good">Ready to close</span>
      </div>
    );
  return (
    <div className="flex w-full items-center gap-2 rounded-xl bg-sunk/70 px-3 py-2">
      <span className="num text-xs text-ink-3">5000.24</span>
      <span className="num ml-auto text-xs text-ink">$2,194.45</span>
      <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-medium text-ink-2 shadow-lift">Copy</span>
    </div>
  );
}

/** Read on every visit: the founding places left are a live count (D-041). */
export const dynamic = "force-dynamic";

export default async function Home() {
  const app = wire();
  const features = featuresWith({ square: app.connectionEnv.square === "production", quickbooks: app.connectionEnv.quickbooks === "production" });
  const { appName } = app;
  const { left, total } = await app.foundingOffer();
  const founding = left > 0;
  const plans = founding ? FOUNDING_PLANS : FULL_PLANS;
  const from = plans[0]?.price;
  const join = founding ? "Become a founding distillery" : "Start your free trial";

  return (
    <>
      <SiteHeader tone="dark" />
      <main id="main">
        {/* Hero */}
        <section className="relative isolate overflow-hidden bg-char pt-16 text-paper sm:pt-24">
          <div aria-hidden className="hero-glow pointer-events-none absolute inset-0 -z-10" />
          <div className={WRAP}>
            <div className="max-w-[980px]" data-enter>
              <h1 className="font-serif text-[44px] leading-[1.02] font-semibold tracking-[-0.035em] text-paper sm:text-[64px] lg:text-[80px]">
                Close your distillery&apos;s month in an afternoon.
              </h1>
              <p className="mt-7 max-w-2xl text-lg leading-relaxed text-paper/75 sm:text-xl">
                TTB reports for US craft distilleries that you can trace line by line, and no more spreadsheet compiling. Every number on your 5110
                reports opens the entries behind it, and before you switch, I rebuild your last filed reports from your own data.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href="/sign-in" className="btn-primary min-h-12 px-6 text-[15px]">
                  {join}
                </Link>
                <a href="#how" className="btn min-h-12 bg-white/10 px-6 text-[15px] text-paper ring-1 ring-white/15 hover:bg-white/15">
                  See how it works
                </a>
                {from ? (
                  <span className="text-sm text-paper/55 sm:ml-3">
                    7 days free, then from <span className="num text-spirit">{from}</span> a month{founding ? ", locked for three years" : ""}.
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <div className="relative mt-14 sm:mt-20">
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-[38%] bg-paper" />
            <svg aria-hidden className="hero-meniscus absolute inset-x-0 bottom-[38%] h-6 w-[200%] text-paper" viewBox="0 0 1200 24" preserveAspectRatio="none">
              <path d="M0 12 C 150 0 300 0 450 12 S 750 24 900 12 S 1050 0 1200 12 V24 H0z" fill="currentColor" />
            </svg>
            <div className={`${WRAP} relative`}>
              <div className="hero-preview">
                <ProductPreview />
              </div>
            </div>
          </div>
        </section>

        {/* Process band: every stage of the still house, joined by one amber line (spirit) at the base */}
        <section aria-labelledby="process-h" className="pt-16 sm:pt-20">
          <div className={WRAP}>
            <h2 id="process-h" className="font-serif text-2xl font-medium tracking-[-0.015em] text-ink sm:text-[28px]">
              Mash to bottle, on one ledger
            </h2>
            <ol className="mt-10 grid grid-cols-3 gap-y-10 lg:grid-cols-6">
              {PROCESS.map((p, i) => (
                <li
                  key={p.label}
                  className={`relative flex flex-col items-center ${
                    i < PROCESS.length - 1
                      ? "after:absolute after:top-[102px] after:left-1/2 after:h-0.5 after:w-full after:rounded-full after:bg-spirit lg:after:top-[158px]"
                      : ""
                  } ${i === 2 ? "max-lg:after:hidden" : ""}`}
                >
                  <StageArt art={p.art} size={160} fluid className="relative z-10 size-[104px] lg:size-[160px]" />
                  <span className="mt-3 text-sm font-medium text-ink-2">{p.label}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Person, problem, pain */}
        <section aria-labelledby="month-h" className="py-20 sm:py-28">
          <div className={WRAP}>
            <h2 id="month-h" className="max-w-4xl font-serif text-2xl leading-snug font-medium tracking-[-0.015em] text-ink sm:text-[34px] sm:leading-[1.25]">
              You run a craft distillery. You mash, ferment and run the stills, fill barrels and wait years for some of them, bottle, pour in your
              tasting room and sell through a distributor. And on the 15th of every month, somebody has to turn all of that into TTB reports.
            </h2>
            <div className="mt-14 grid gap-10 md:grid-cols-2 md:gap-16">
              <div>
                <h3 className="font-serif text-xl font-semibold text-ink">That somebody is usually you</h3>
                <p className="mt-3 leading-relaxed text-ink-2">
                  Production, storage and processing each get their own report, and the numbers have to agree across all three plus the excise
                  return. The data lives in a spreadsheet of barrels, a production log, the POS and QuickBooks. The software that ties it together
                  either skips the financials or costs $20,000 to $50,000 a year and months to set up. The cheap tools don&apos;t handle sales at all.
                </p>
                <ul className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {FORMS.map((f) => (
                    <li key={f.form} className="rounded-xl bg-card px-3 py-2.5 shadow-lift">
                      <span className="num block text-sm text-ink">{f.form}</span>
                      <span className="text-xs text-ink-3">{f.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-serif text-xl font-semibold text-ink">So month-end eats days</h3>
                <p className="mt-3 leading-relaxed text-ink-2">
                  You chase a regauge that never got written down, reconcile proof gallons by hand, and sign a federal report you can&apos;t fully
                  trace. Every month it&apos;s the same work, and the liability is on your signature.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" aria-labelledby="how-h" className="scroll-mt-16 bg-sunk/60 py-20 sm:py-28">
          <div className={WRAP}>
            <h2 id="how-h" className=" max-w-3xl font-serif text-3xl font-medium tracking-tight text-ink sm:text-[40px] sm:leading-tight">
              The month, from the still house to Pay.gov
            </h2>
            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {STEPS.map((step, i) => (
                <li key={step.title} className="card-link flex flex-col p-5">
                  <div className="flex items-start lg:min-h-[72px]" aria-hidden="true">
                    <StepVisual index={i} />
                  </div>
                  <h3 className="mt-4 font-semibold text-ink">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{step.body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-8 flex items-start gap-2.5 text-sm text-ink-2">
              <span className="mt-0.5 size-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
              <span>
                <b className="font-semibold text-ink">Agents never file, pay or send.</b> They write drafts. You approve each one, and you file in
                Pay.gov.
              </span>
            </p>
          </div>
        </section>

        {/* Your AI (D-035) */}
        <section aria-labelledby="ai-h" className="pt-20 sm:pt-28">
          <div className={WRAP}>
            <div className="grid gap-8 rounded-[22px] bg-char p-7 text-paper sm:p-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
              <div>
                <p className="lbl text-spirit">Made for your AI</p>
                <h2 id="ai-h" className="mt-2 font-serif text-3xl font-medium tracking-tight text-paper sm:text-[40px] sm:leading-tight">
                  Run the distillery by talking to it
                </h2>
                <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-paper/75">
                  {appName} plugs into Claude, ChatGPT or any assistant that takes connectors. Ask what&apos;s in a tank, say a reading, or check whether the
                  month is ready to close. You hook it up during setup in about five minutes, and {appName} is built to be used that way.
                </p>
                <p className="mt-3 max-w-xl text-sm text-paper/60">Not sure how? The setup walks you through it, and help is one tap away on every page.</p>
              </div>
              <div className="space-y-2.5 text-sm" aria-hidden="true">
                <p className="ml-auto w-fit max-w-[18rem] rounded-[18px] rounded-br-sm bg-paper px-4 py-2.5 text-ink">Which barrels are oldest?</p>
                <p className="w-fit max-w-[20rem] rounded-[18px] rounded-bl-sm bg-white/10 px-4 py-2.5 text-paper">
                  Barrels 3, 7 and 12, all filled in March 2024. Want their proof gallons?
                </p>
                <p className="ml-auto w-fit max-w-[18rem] rounded-[18px] rounded-br-sm bg-paper px-4 py-2.5 text-ink">FV-2, gravity 1.010, 82 degrees</p>
                <p className="w-fit rounded-[18px] rounded-bl-sm bg-white/10 px-4 py-2.5 text-paper">
                  Ready to log for FV-2. <span className="font-semibold text-spirit">Post</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Solution */}
        <section aria-labelledby="solution-h" className="py-20 sm:py-28">
          <div className={WRAP}>
            <h2 id="solution-h" className=" max-w-3xl font-serif text-3xl font-medium tracking-tight text-ink sm:text-[40px] sm:leading-tight">
              {appName} runs a distillery from one record of everything that happened
            </h2>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-2">
              Stock, barrels, proof gallons, costs and tax all come from it, and you can open any number to see where it came from.
            </p>
            <ul className="mt-14 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f) => (
                <li key={f.title} className="group border-t border-line-2 pt-5 transition-colors hover:border-accent">
                  <h3 className="font-semibold text-ink">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{f.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" aria-labelledby="pricing-h" className="scroll-mt-16 bg-sunk/60 py-20 sm:py-28">
          <div className={WRAP}>
            <h2 id="pricing-h" className=" font-serif text-3xl font-medium tracking-tight text-ink sm:text-[40px] sm:leading-tight">
              {founding ? "Founding membership" : "Pricing"}
            </h2>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-2">
              {founding
                ? `The first ${total} paying distilleries pay half the full price, locked for three years. Every size gets every feature; the price follows the proof gallons you produce in a year.`
                : "Every size gets every feature. The price follows the proof gallons you produce in a year."}
            </p>
            <p className="mt-4 text-[15px] text-ink-2">
              {founding ? (
                <>
                  <b className="num font-semibold text-ink">
                    {left} of {total}
                  </b>{" "}
                  founding places left. When they&apos;re taken, new distilleries pay the full price shown on each size.
                </>
              ) : (
                `All ${total} founding places are taken.`
              )}
            </p>
            <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {plans.map((plan, n) => (
                <li key={plan.id} className="card-link flex gap-4 p-6">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <h3 className="lbl">{plan.name}</h3>
                    <p className="mt-2 font-semibold text-ink">{plan.size}</p>
                    <p className="mt-auto flex items-baseline gap-1.5 pt-8">
                      <span className="font-serif text-[44px] leading-none font-semibold tracking-[-0.03em] text-ink">{plan.price}</span>
                      <span className="text-sm text-ink-3">{plan.period}</span>
                    </p>
                    {founding && <p className="num mt-2 text-sm text-ink-3">Full price {FULL_PLANS[n]?.price}</p>}
                  </div>
                  <Vessel fill={(n + 1) / plans.length} className="h-auto w-4 self-stretch" />
                </li>
              ))}
            </ul>
            <div className="mt-4 grid gap-8 rounded-[18px] bg-card p-6 shadow-lift sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <h3 className="font-semibold text-ink">{founding ? "Every founding size includes" : "Every size includes"}</h3>
                <ul className="mt-4 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
                  {(founding ? FOUNDING_FEATURES : FULL_FEATURES).map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-[15px] text-ink-2">
                      <Check size={14} className="mt-1 shrink-0 text-good" />
                      {f}
                    </li>
                  ))}
                </ul>
                <p className="mt-5 text-sm text-ink-3">
                  Your outside bookkeeper gets a free seat that covers every distillery they keep books for.
                </p>
              </div>
              <Link href="/sign-in" className="btn-primary w-full px-6 text-[15px] lg:w-auto">
                {join}
              </Link>
            </div>
          </div>
        </section>

        {/* Guarantee */}
        <section aria-labelledby="guarantee-h" className="bg-char py-20 text-paper sm:py-28">
          <div className={`${WRAP} grid gap-10 md:grid-cols-[auto_1fr] md:items-center md:gap-16`}>
            <div className="flex justify-center md:justify-start">
              <span className="stamp border-spirit transition-transform duration-500 ease-[var(--ease-spring)] hover:rotate-[-9deg] hover:scale-105 px-7 py-5 text-base text-spirit" aria-hidden="true">
                Proof
                <br />
                Guarantee
                <span className="mt-1 block text-[10px] tracking-[0.1em]">14 days</span>
              </span>
            </div>
            <div className="max-w-2xl">
              <h2 id="guarantee-h" className="font-serif text-3xl font-medium tracking-tight text-paper sm:text-[44px] sm:leading-tight">
                The Proof Guarantee
              </h2>
              <p className="mt-5 text-lg leading-relaxed text-paper/75">
                Send your data and your last filed TTB reports. If I can&apos;t reproduce those reports with every difference explained within 14
                days of getting complete data, you get every dollar back. After that, cancel any month.
              </p>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq-h" className="py-20 sm:py-28">
          <div className={`${WRAP} grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16`}>
            <div>
              <h2 id="faq-h" className="font-serif text-3xl font-medium tracking-tight text-ink sm:text-[40px] sm:leading-tight">
                Questions distillers ask
              </h2>
              <p className="mt-4 text-ink-2">
                More in the{" "}
                <Link href="/help" className="text-accent-2 underline decoration-accent/30 underline-offset-4 transition-colors hover:decoration-accent">
                  help centre
                </Link>
                .
              </p>
            </div>
            <div className="divide-y divide-line border-y border-line">
              {FAQ.map((item) => (
                <details key={item.q} className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 py-4 font-semibold text-ink transition-colors hover:text-accent-2 [&::-webkit-details-marker]:hidden">
                    <span className="flex-1">{item.q}</span>
                    <Chevron size={14} className="shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-90" />
                  </summary>
                  <p className="pr-8 pb-5 leading-relaxed text-ink-2">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Close */}
        <section aria-labelledby="close-h" className="pb-20 sm:pb-28">
          <div className={`${WRAP}`}>
           <div className="relative isolate flex flex-col gap-6 overflow-hidden rounded-[28px] bg-accent p-8 text-white shadow-copper sm:p-12 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 id="close-h" className="font-serif text-3xl font-semibold tracking-[-0.02em] text-white sm:text-[40px]">
                See November at the sample distillery
              </h2>
              <p className="mt-2 text-white/80">Sign in with an email code. The sample distillery is there before you set up your own.</p>
            </div>
            <Link href="/sign-in" className="btn min-h-12 w-full shrink-0 bg-white px-6 text-[15px] text-accent-2 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.4)] hover:bg-paper md:w-auto">
              Open the sample distillery
            </Link>
           </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
