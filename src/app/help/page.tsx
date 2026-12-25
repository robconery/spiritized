import type { Metadata } from "next";
import { FOUNDING_SEATS } from "@/core/billing/model";
import { DocPage, Note, PROSE } from "@/components/site/doc-page";
import { CONTACT_EMAIL } from "@/components/site/site-footer";
import { wire } from "@/wiring";

export const metadata: Metadata = {
  title: "Help",
  description: "How to set up your distillery, work the agent inbox, log work on the floor, close the month and file in Pay.gov.",
};

const SECTIONS = [
  { id: "getting-started", title: "Getting started" },
  { id: "agent-inbox", title: "The agent inbox" },
  { id: "floor", title: "Logging work on the floor" },
  { id: "barrels", title: "Barrels and the warehouse" },
  { id: "closing", title: "Closing the month" },
  { id: "orders", title: "Orders and costs" },
  { id: "importing", title: "Importing data" },
  { id: "bookkeepers", title: "Bookkeepers" },
  { id: "ask", title: "Ask your distillery" },
  { id: "connect", title: "Connect AI" },
  { id: "billing", title: "Billing" },
  { id: "your-data", title: "Your data" },
  { id: "faq", title: "FAQ" },
] as const;

export default function HelpPage() {
  const { appName } = wire();
  return (
    <DocPage
      eyebrow="Help centre"
      title={`How to run your month in ${appName}`}
      intro={
        <>
          Everything on one page. Can&apos;t find it? Write to <a className="text-accent-2 underline decoration-accent/30 underline-offset-4 hover:decoration-accent" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </>
      }
    >
      <div className="grid gap-10 lg:grid-cols-[220px_1fr] lg:gap-16">
        <nav aria-labelledby="toc-h" className="lg:sticky lg:top-24 lg:self-start">
          <h2 id="toc-h" className="lbl">
            On this page
          </h2>
          <ol className="mt-3 grid grid-cols-1 gap-0.5 sm:grid-cols-2 lg:grid-cols-1">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="-mx-3 flex min-h-11 items-center rounded-lg px-3 text-[15px] text-ink-2 transition-colors hover:bg-sunk hover:text-ink lg:min-h-10"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className={`max-w-[70ch] ${PROSE}`}>
          <Note>
            <strong>Hook up your AI first.</strong> {appName} is made to be run by talking to an AI assistant like Claude or ChatGPT. Until yours is
            connected with the {appName} connector, {appName} won&apos;t work the way it&apos;s meant to. See <a href="#connect">Connect AI</a>; it takes
            about five minutes.
          </Note>
          <p>
            <b>Help is always here.</b> In the app, tap the round <b>?</b> in the corner of any page for this guide, the walkthrough, or a real person by
            email. Want the walkthrough again now? <a href="/app?tour=1">Take the tour</a>.
          </p>
          <Note>
            <strong>{appName} does not file with TTB.</strong> Agents write drafts, including the drafts of your TTB reports and excise return. You
            review every draft, you file in Pay.gov yourself, and you are responsible for what you file.
          </Note>

          <h2 id="getting-started">Getting started</h2>
          <h3>Sign in</h3>
          <p>
            Sign in with a one-time code sent to your email, or with Google. There is no password to remember. Each code works once; ask for a new one if it
            has expired.
          </p>
          <h3>The sample distillery</h3>
          <p>
            Your first sign-in opens Sample Distilling Co., a made-up distillery with a month of work in it: barrels, still runs, sales and four agent
            drafts waiting. Approve, edit and reject freely. Nothing you do there touches a real distillery.
          </p>
          <h3>Set up your distillery</h3>
          <p>When you are ready, set up your own distillery. You need three things:</p>
          <ul>
            <li>the distillery&apos;s name, as it appears on your permit;</li>
            <li>your DSP registry number, as it appears on your permit and reports;</li>
            <li>the state you operate in.</li>
          </ul>
          <h3>Invite your team</h3>
          <p>Invite people by email and give each one a role:</p>
          <ul>
            <li>
              <strong>Owner</strong>: approves drafts, closes the month, manages billing and invites people.
            </li>
            <li>
              <strong>Bookkeeper</strong>: works the drafts and the books with you, and reads the reports.
            </li>
            <li>
              <strong>Staff</strong>: logs work on the floor and sees barrels and stock.
            </li>
          </ul>

          <h2 id="agent-inbox">The agent inbox</h2>
          <p>Agents read what was logged and imported, find what needs doing, and write it up as a draft. Four agents work on your month:</p>
          <ul>
            <li>
              <strong>Reconciler</strong> matches tasting-room and shop sales against case goods removals, and drafts the entry for any gap.
            </li>
            <li>
              <strong>Capture</strong> turns supplier invoices into receipts, and marks lines that differ from what you usually book.
            </li>
            <li>
              <strong>Warehouse</strong> checks barrel regauges against barrels of the same age and flags unusual losses.
            </li>
            <li>
              <strong>Close</strong> drafts the month&apos;s reports and flags lines that stand out against your prior months.
            </li>
          </ul>
          <p>
            Each draft shows what the agent found, the source files and the rows it used, and the change it proposes. You have three choices:
          </p>
          <ul>
            <li>
              <strong>Approve</strong> posts the change as proposed.
            </li>
            <li>
              <strong>Edit</strong> lets you change the values first. Your edit is kept with the draft.
            </li>
            <li>
              <strong>Reject</strong> sends it back. Nothing is recorded.
            </li>
          </ul>
          <p>
            <strong>Nothing posts until you approve it.</strong> Agents never file, pay or send.
          </p>

          <h2 id="floor">Logging work on the floor</h2>
          <p>Log work from a phone as it happens. Each kind of entry asks only for what TTB needs:</p>
          <ul>
            <li>
              <strong>Still runs</strong>: wine gallons and proof of what came off the still.
            </li>
            <li>
              <strong>Barrel fill</strong>: the barrel, wine gallons and entry proof.
            </li>
            <li>
              <strong>Regauge</strong>: the barrel&apos;s current wine gallons and proof.
            </li>
            <li>
              <strong>Dump</strong>: the barrel emptied for processing, with its final gauge.
            </li>
            <li>
              <strong>Bottling</strong>: the product, bottles filled and their size and proof.
            </li>
            <li>
              <strong>Taxpaid removals</strong>: what left bond with tax paid, for the excise return.
            </li>
          </ul>
          <h3>Without a signal</h3>
          <p>
            Open the floor once with a connection and it stays on that phone. After that you can open it and log work with no signal. Each entry says it is
            waiting and sends when the phone is back online. The phone also keeps a half-typed form, so a dead battery doesn&apos;t cost you your entry. If an
            entry can&apos;t be posted, for example because the month was closed meanwhile, it stays on the phone with the reason.
          </p>
          <h3>Gauging</h3>
          <p>
            Type the gallons, the hydrometer proof and the temperature as you read them. {appName} corrects the proof and the volume to 60°F with Tables 1
            and 7 of the TTB Gauging Manual and keeps your readings on the entry. If you already corrected them yourself, leave the temperature empty.
          </p>
          <h3>Proof gallons</h3>
          <p>Every entry works out its proof gallons the same way, and keeps the inputs on the entry:</p>
          <p>
            <code>proof gallons = wine gallons × proof / 100</code>
          </p>
          <p>
            For example, a barrel filled with 53.0 wine gallons at 120 proof holds <code>53.0 × 120 / 100 = 63.60</code> proof gallons.
          </p>
          <h3>Undo</h3>
          <p>
            You undo an entry by reversing it. The reversal is a new entry that cancels the original; the original stays in the history, so every
            report can still be traced.
          </p>

          <h2 id="barrels">Barrels and the warehouse</h2>
          <p>The warehouse lists every barrel in storage with its age, its rack location and its proof gallons at the last gauge.</p>
          <p>
            The <strong>turning 2 this month</strong> list shows barrels that reach two years old this month, so you can plan regauges, dumps and
            labels before the date.
          </p>
          <p>Open a barrel to see its whole history: the fill, every regauge, transfers and the dump.</p>

          <h2 id="closing">Closing the month</h2>
          <p>As the month&apos;s entries and approvals come in, Close keeps four report drafts up to date:</p>
          <ul>
            <li>
              <strong>TTB F 5110.40</strong>, the monthly report of production operations;
            </li>
            <li>
              <strong>TTB F 5110.11</strong>, the monthly report of storage operations;
            </li>
            <li>
              <strong>TTB F 5110.28</strong>, the monthly report of processing operations;
            </li>
            <li>
              <strong>TTB F 5000.24</strong>, the excise tax return.
            </li>
          </ul>
          <p>
            Every line of a draft opens the entries behind it. If a number looks wrong, open it, find the entry, and reverse or correct it at the
            source.
          </p>
          <h3>The checklist and closing</h3>
          <p>
            The checklist shows what is left before you can close: drafts waiting in the inbox, barrels without a gauge, sales not yet imported. When
            it is clear, close the month.
          </p>
          <h3>The filing packet</h3>
          <p>
            Closing produces a filing packet: each report laid out field by field, with a copy button on every field so you can paste it into Pay.gov
            without retyping. File each report in Pay.gov yourself.
          </p>
          <h3>Mark filed</h3>
          <p>
            After you file, mark the month filed and enter the Pay.gov confirmation number. It is kept with the month, next to the reports you filed.
          </p>
          <Note>
            TTB operations reports are due by the 15th of the month after the month they cover. Report drafts must be reviewed before you file. The
            product does not file with TTB.
          </Note>

          <h2 id="orders">Orders and costs</h2>
          <h3>Orders</h3>
          <p>
            Enter an order from a distributor, a shop or a bar under <b>Orders</b>. Its bottles are kept from the oldest lot first, and you can pick another
            lot. Print the pick list, and when the order is delivered, mark it: {appName} records the taxpaid removal and issues the invoice.
          </p>
          <p>
            Under <b>Price lists</b> you set prices for a group of customers. A product you leave out sells at its own price from Setup.
          </p>
          <h3>Costs</h3>
          <p>
            <b>Costs</b> shows what each batch, barrel, bottle and case cost you, and your margin by product and kind of customer. Type what you pay for
            grain, barrels, packaging and labor once, and change a price when it changes. If a price is missing, the page names it and marks the figures it
            affects.
          </p>
          <p>Spirit lost to evaporation keeps its cost on what is left in the barrel, so older bottles show their true cost.</p>

          <h2 id="importing">Importing data</h2>
          <h3>Moving from another system</h3>
          <p>
            Open <b>Setup</b> and choose <b>Switch from another system</b>. Upload an export or your own spreadsheet, as Excel or CSV. The columns can be
            in any order; {appName} guesses which is which and you correct it.
          </p>
          <ol>
            <li>Say which month you filed last, and bring in that month&apos;s barrels, tanks, bottles and transactions. They stay out of your ledger.</li>
            <li>Type the numbers from the reports you filed. {appName} rebuilds the month and compares line by line. Each difference needs a cause.</li>
            <li>Upload what is on hand on the first of the next month. Rows that conflict or can&apos;t be matched wait for you; the rest post when you say so.</li>
            <li>Set the old system to read-only and finish the switch.</li>
          </ol>
          <p>An import can be undone as a whole. Every entry it made is reversed, and you get the file back to change.</p>
          <h3>POS sales</h3>
          <p>Import tasting-room and shop sales as a CSV file with this header row:</p>
          <p>
            <code>date,sku,units,channel</code>
          </p>
          <ul>
            <li>
              <code>date</code>: the day of the sale, as <code>2026-11-21</code>;
            </li>
            <li>
              <code>sku</code>: your product code, matching the product in {appName};
            </li>
            <li>
              <code>units</code>: bottles sold, a whole number;
            </li>
            <li>
              <code>channel</code>: where it sold, for example <code>tasting-room</code> or <code>shop</code>.
            </li>
          </ul>
          <p>Reconciler compares the imported sales with your case goods removals and drafts any difference.</p>
          <h3>Square and QuickBooks</h3>
          <p>
            <b>Connections</b> shows whether each one is open. Once it is, the owner connects the account there and {appName} asks you to confirm which
            Square item is which product, or which QuickBooks account takes which entry, before anything moves. Bottles in the tasting room are counted on
            the <b>Tasting room</b> page with or without Square.
          </p>
          <h3>Supplier invoices</h3>
          <p>
            Enter a supplier invoice by typing its lines: item, quantity, unit price. Capture turns it into a receipt draft for you to approve.
          </p>

          <h3>Taking your data out</h3>
          <p>
            Open <b>Account</b> and choose <b>Export everything</b>. You get one zip file with the ledger, barrels, reports, products, customers and
            invoices as spreadsheets, plus the same records in one JSON file for another system. The owner and the back office can do it any time, also
            after the plan ends.
          </p>

          <h2 id="bookkeepers">Bookkeepers</h2>
          <p>
            A bookkeeper signs in once and sees every distillery they serve, each with its month&apos;s state and the drafts waiting. Open one to work
            in it. Every plan includes a free seat for your outside bookkeeper.
          </p>

          <h2 id="ask">Ask your distillery</h2>
          <p>
            Ask appears once your company connects its own Claude or ChatGPT account on the <b>Connect AI</b> page (see below). Until then it stays out of
            the way.
          </p>
          <p>
            Open <b>Ask</b> (the middle button on a phone) and ask in plain words: what&apos;s in FV-3, which barrels are oldest, what still blocks the
            month. Tap the microphone and say it; it asks as soon as you stop talking. Every lookup shows above the answer, and every number comes from
            your ledger.
          </p>
          <p>
            Say a reading or a change, like &ldquo;FV-2, gravity 1.010, 82 degrees&rdquo;, and it comes back as a card. Nothing posts until you tap{" "}
            <b>Post</b>, it posts under your name, and <b>Undo</b> takes it back.
          </p>

          <h2 id="connect">Connect AI</h2>
          <p>
            This is the most important step in setting up. {appName} is built to work with your AI, and it won&apos;t work the way it&apos;s meant to until
            you connect one.
          </p>
          <p>
            There are two ways, both on the <b>Connect AI</b> page. <b>The connector (start here):</b> add {appName} to the assistant you already use; the
            steps are below. <b>Built in:</b> an owner connects your company&apos;s own Claude or ChatGPT
            account by pasting an API key once, and everyone in the company can use Ask. Questions bill to that account. {appName} checks the key
            before saving it and stores it encrypted.
          </p>
          <p>
            <b>The connector:</b> any assistant that speaks MCP, such as Claude, ChatGPT, Grok or Muse, can connect with your {appName} address.
            In Claude, go to Settings, then Connectors, add a custom connector and paste it. In ChatGPT, go to Settings, then Apps &amp; Connectors,
            and create one with OAuth. It sends you to {appName} to sign in and pick your company, and runs on your assistant&apos;s own plan.
          </p>
          <p>
            Either way the AI works as you, with your role. It can&apos;t file with TTB, pay anything or send email, and every entry it makes shows
            your name in the ledger. Disconnect it any time from the Connect AI page.
          </p>

          <h2 id="billing">Billing</h2>
          <p>
            {appName} has four sizes, set by the proof gallons you produce in a year. Every size includes every feature. The first {FOUNDING_SEATS}{" "}
            paying distilleries get the founding price, locked for three years; after them, new distilleries pay the full price. Both prices and the
            founding places left are in the <a href="/#pricing">pricing section</a>.
          </p>
          <p>
            Payments run through Stripe. {appName} never sees or stores your card number. Change your card, see invoices or cancel from your account
            page, which opens Stripe&apos;s billing portal.
          </p>

          <h2 id="your-data">Your data</h2>
          <ul>
            <li>Your records belong to you. Export everything any time.</li>
            <li>If you cancel, you keep read access for 12 months, and can export again during that time.</li>
            <li>Your data is never used to train AI models.</li>
          </ul>
          <p>
            The details are in the <a href="/privacy">privacy policy</a> and the <a href="/terms">terms</a>.
          </p>

          <h2 id="faq">FAQ</h2>
          <h3>Does {appName} file my reports with TTB?</h3>
          <p>No. It drafts them. You review each one and file in Pay.gov yourself.</p>
          <h3>Can an agent change my records on its own?</h3>
          <p>No. An agent only writes drafts. A person on your team approves each one before anything posts.</p>
          <h3>I approved something by mistake. What now?</h3>
          <p>Reverse the entry. The reversal is recorded, and the original stays in the history.</p>
          <h3>Can I try it without my own data?</h3>
          <p>Yes. The sample distillery is there from your first sign-in.</p>
        </article>
      </div>
    </DocPage>
  );
}
