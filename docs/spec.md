# Spec: [Product], the craft distillery system

Status: draft, Dec 16, 2026. Written from the idea pipeline run (`docs/ideas/ekos-replacement/report.md`), Rob's teardown PDF (project files, Dec 5, 2026) and Rob's direction on Dec 16: build the whole product, no phase gates, craft distilleries first, starting with Rob's friend's distillery. Breweries are the second segment. Anything not settled is in Open questions.

## Problem
A craft distillery files four monthly federal reports (TTB F 5110.40 production, 5110.11 storage, 5110.28 processing, and the 5000.24 excise return), and the numbers must agree across the three accounts. Most compile them by hand from a barrel spreadsheet, a production log, the POS and QuickBooks. The software that ties this together either skips the financials or costs $20,000 to $50,000+ a year and months to deploy; the cheap tools have no sales or accounting (`docs/ideas/ekos-replacement/research.md`, distillery addendum). The owner signs a tax report they can't fully trace, and month-end eats days.

## Who it's for
- **Payer:** the owner of a US craft distillery (a TTB distilled spirits plant) that distills, ages in barrels, bottles, sells through a tasting room and distributors.
- **Daily users:** the distiller and cellar staff on the floor (phone), the owner or manager at the desk, and the person who closes the month: the owner or an outside bookkeeper.
- **First customer:** Rob's friend's distillery, free as a design partner (D-007). On Ekos today; mid-size; barrel-ages; sells in its tasting room, through distributors and in its own shop; in Hawaii; files its own TTB reports. Then their distiller friends, who pay.
- **Second segment:** US craft breweries on Ekos (brewery research and offer kept in `docs/ideas/ekos-replacement/`).

## Goals
1. The friend's distillery runs its daily operations and its month-end on the product, and closes a month in an afternoon.
2. Every TTB report line is computed from the ledger and opens the entries behind it.
3. Before any distillery cuts over, its last filed TTB reports are reproduced from its own data with every difference explained.
4. Ten paying founding distilleries, then a path to about 280 producers at about $300 a month ($1M a year), with breweries.

## Non-goals (out of scope)
- Filing with TTB. The product prepares values and evidence; a person files in Pay.gov (no TTB filing API exists, PDF p. 18).
- Being an accounting system. It sends entries to QuickBooks Online.
- Label approvals (COLAs) and formula filings.
- Wine, and industrial or denaturing DSP operations (5110.43).
- QuickBooks Desktop.
- Native app-store apps, unless offline storage or camera scanning prove unreliable in the installable web app.
- Feature tiers or add-ons.

## Constraints
- Starter kit stack: vinext on Cloudflare Workers, D1 with Drizzle, R2, Better Auth, Stripe, Tailwind 4, bun. Hexagonal-lite with CQS, enforced by `bun run arch`.
- One codebase for desk and floor; the floor app is an installable web app that works offline.
- Solo operator with coding agents; the friend uses each sprint as it lands.
- Tax rates, thresholds, gauging tables and form line mappings are dated data, not code.

## Product principles (from the PDF, kept)
- **One ledger.** Stock, volume, proof gallons, cost and tax all derive from one append-only record of events. Nothing is edited in place.
- **Floor first.** Each production workflow is designed for a wet phone in the still house, then for a desk.
- **No Save button, no dead ends.** Entries save as typed. Any entry can be reversed by its author. No fix needs a support ticket.
- **Warn, don't block.** A negative balance or missing lot raises an exception; work continues; exceptions must clear before a period closes.
- **Fast.** Screens render from data on the device: under 200 ms to respond, online or offline.
- **The data belongs to the customer.** Full export any time. API in every plan.
- **Agents propose, people approve.** Agent work touching money, tax or inventory arrives as a draft.
- **Defaults over settings.** If 90% would choose the same option, it isn't an option.

## Domain model
The system of record is an append-only ledger of events per organization. Balances, barrel contents, costs, tax liability and report lines are computed from it.

**Entities:** Organization (one ledger) · Site (a DSP with its TTB registry number; or a tax-paid location such as the tasting room) · Location (fermenter, still, tank, barrel rack, warehouse zone, bottling line; printable QR label) · Item (grain, yeast, botanicals, barrels, bottles, closures, labels, finished SKUs) · Lot · Recipe (mash bill and process, versioned) · Batch (a mash or fermentation) · Distillation run (charge, cuts, output) · Barrel (serialized: cooperage, size, char, fill date, entry proof, location) · Gauge (wine gallons, proof, temperature, proof gallons, method) · Account (TTB account: production, storage, processing) · Bottling run · Customer account (distributor, retailer, consumer) · Order, invoice, payment · Purchase order, receipt, bill · Period (one TTB month per site: open, in review, closed) · Filing (snapshot of each report with the events behind each line, kept forever) · Draft (proposed events from an agent or import).

**Event types:** received, mashed, fermented, distilled (with cut: heads, hearts, tails, feints), gauged, transferred between accounts (production to storage, storage to processing), barrel filled, barrel regauged, barrel dumped, blended, proofed (water added), bottled, moved, counted, removed taxpaid, removed tax-free, transferred in bond, returned, destroyed, loss recorded, cost adjusted, reversed.

Every event carries: a client-generated id (idempotency key), organization, site, type, time it happened, time it was recorded, who or what recorded it (person, agent, integration), the device, quantities in base units (liters, kilograms, percent ABV; proof gallons derived), the lots, barrels and batches involved, the TTB account, and the event it reverses if any.

**Rules:**
1. **Units.** Store liters, kilograms and ABV. Display wine gallons, proof and proof gallons. Tax math uses the units the form requires.
2. **Gauging.** Proof gallons = wine gallons x proof / 100, with temperature correction from the TTB Gauging Manual tables (27 CFR part 30) held as data. Each gauge keeps its raw inputs.
3. **Corrections.** A reversal event plus a new event. The original stays visible.
4. **Closed periods.** No events dated in a closed period. Corrections post in the open period as prior-period adjustments.
5. **Costing.** Actual cost by lot; costs follow volume through transfers, barrels, blends and bottling in proportion; losses stay with the batch or barrel; overhead one rate per proof gallon, set by the owner.
6. **Genealogy.** Batches, runs, barrels and bottlings form a graph; one query answers a recall either way.
7. **Conservation.** For every vessel, barrel, account and period: opening plus additions equals removals plus losses plus closing, in proof gallons. Checked continuously; any break is an exception.
8. **Time.** Happened-at and recorded-at are separate; offline entries keep happened-at.
9. **Identity.** Every event has an idempotency key; a retry never doubles an entry.

## Features
Each feature lists its acceptance criteria (given/when/then; they become BDD specs). Build order is in `docs/plan.md`.

### F1. Landing page and founding membership
The landing copy in `docs/ideas/ekos-replacement/landing.md` on the kit's front page; founding plans in `src/billing/plans.ts`; Stripe Checkout.
- Given a visitor on the home page, when it loads, then they see the hero, person, problem, pain, solution, plans, guarantee and FAQ from `landing.md` (Story and Struggle left out).
- Given a signed-in owner, when they pick a founding tier and pay, then their organization is on that plan and the account page shows it.
- Given a founding member, when they open the account page, then it states the locked price and the date the lock ends.

### F2. Setup: sites, locations, items and labels
- Given a new organization, when the owner adds a DSP site with its registry number, then the site appears with its three TTB accounts.
- Given a site, when the owner adds fermenters, stills, tanks and barrel racks, then each gets a printable QR label.
- Given an owner on first sign-in, when the dashboard loads, then a sample distillery is shown (mash fermenting, a still run due, barrels aging, a month ready to close) until they add their own site.

### F3. Ledger and offline sync
- Given a device with no connection, when a user records 500 events, then each shows at once and all reach the server within 10 seconds of reconnecting.
- Given an event sent twice with the same id, when the server receives both, then the ledger holds one event.
- Given an entry made by a user, when that user reverses it, then a reversal event is recorded and the original stays visible in history.
- Given two devices whose transfers overdraw one tank, when both sync, then both post and a conservation exception appears.

### F4. Floor app: production
Mash, ferment, distill. Readings typed or spoken ("fermenter 3, gravity 1.010, 82 degrees").
- Given a recipe, when the distiller starts a mash, then a batch with a checklist of steps and target values is created and scanned grain lots are deducted.
- Given a distillation run, when the distiller records the charge and the heads, hearts and tails cuts with volume and proof, then proof gallons per cut are computed and hearts post to the production account output.
- Given a spoken or typed reading, when it is parsed, then the reading posts to the named vessel with its values.
- Given a brand-new user, when they log a full mash and still run from a recipe in airplane mode, then it takes under 5 minutes of screen time.

### F5. Gauging
- Given wine gallons, observed proof and temperature, when a gauge is recorded, then true proof and proof gallons follow the TTB Gauging Manual tables, and the inputs are stored on the event.
- Given a gauge outside the table's range, when it is entered, then the user is warned and the entry still saves as an exception.

### F6. Barrels and warehouse (storage account)
- Given hearts in the production account, when the distiller scans an empty barrel and fills it, then a barrel-filled event moves proof gallons from production to storage with fill date, entry proof and location.
- Given a barrel, when it is regauged, then the difference posts as a storage loss or gain.
- Given barrels, when the owner opens the warehouse view, then each barrel shows age, location, last gauge and proof gallons, filterable by spirit and fill year.
- ✨ Delight: The warehouse lists barrels that reach an age milestone this month (for example two years, the minimum for a "straight" whiskey).
  - Given barrels filled about two years ago, when the warehouse opens in the month they turn two, then they appear in a "turning 2 this month" list.
- Given a barrel dump, when it is recorded, then proof gallons move from storage to processing and the barrel becomes empty.

### F7. Processing and bottling (processing account)
- Given spirits in processing, when the distiller blends and proofs down, then the blend's proof gallons and cost follow from its inputs.
- Given a bottling run, when units by SKU are recorded, then case goods lots are created, yield and loss are computed, and the next screen shows yield against target and cost per case.

### F8. Compliance engine and period close
Drafts of 5110.40, 5110.11, 5110.28 and 5000.24 computed from events; every line opens its events; the close checklist; the filing packet.
- Given events in an open period, when the period dashboard loads, then each report draft shows current values and each line opens the events behind it.
- Given a period with an open exception, when the owner tries to close it, then closing is refused with the list of what must be cleared.
- Given a clear checklist, when the owner closes the period, then its events lock and a filing packet is stored: a facsimile of each report, the values in Pay.gov field order, and the events per line.
- Given a closed period, when the filer enters the Pay.gov confirmation number, then the filing is marked submitted.
- ✨ Delight: The filing packet shows each report's values in Pay.gov field order with a copy button per field, so filing is copy, paste, next.
  - Given a closed period, when the filer opens the packet, then each field has a copy button and the fields follow Pay.gov's order.
- ✨ Delight: From the 1st of the month, the dashboard counts down to the 15th TTB due date and lists what's left to close.
  - Given an open prior period on the 10th, when the dashboard loads, then it shows "5 days until reports are due" and the open checklist items.
- Given a line far outside the prior six periods (for example a loss rate twice the average), when the draft loads, then the line is flagged with the comparison.
- Golden tests: fixed event sets with hand-checked report values, reviewed by a DSP compliance consultant, pass for every form.

### F9. Migration and proof before cutover
- Given the friend's Ekos exports (and any barrel spreadsheet) and last filed reports, when the migration agent runs, then it produces an import plan with every row matched, unmatched or conflicting. Ekos is the first import source (D-009).
- Given opening balances at the start of the last filed month and that month's transactions, when they are replayed, then the drafted reports are compared line by line with the filed ones and every difference is listed with a cause.
- Given barrel history in a spreadsheet, when imported, then each barrel lands with fill date, entry proof, cooperage and location as opening events.

### F10. Sales, distributors and taxpaid removals
- Given a customer account with a price list, when an order is entered, then stock is reserved by lot, oldest first unless overridden.
- Given an order delivered, when the invoice is created, then the removal posts as taxpaid (or in bond, per the account) and appears on the excise draft.
- Given a distributor, when they open the ordering portal, then they see only their products, prices and available quantities.

### F11. Tasting room (Square)
- Given a connected Square account, when setup runs, then it proposes a mapping from each POS item to a SKU or a pour size, and the owner confirms it.
- Given a bottle or cocktail sold on Square, when the sale arrives, then case goods or open-bottle stock is depleted within 5 minutes.
- Given product moved from bond to the tasting room, when the move posts, then it appears as a taxpaid removal on the excise draft.

### F12. QuickBooks Online sync
- Given setup, when the chart of accounts is read, then a mapping is proposed and the bookkeeper confirms it once.
- Given an invoice, receipt, cost of goods entry or excise accrual, when it syncs, then it shows synced, waiting or failed, and a failure states the reason in plain words with the fix.
- Given an entry sent twice, when QuickBooks receives it, then it appears once.

### F13. Costing and reports
- Given a bottling run, when costs are computed, then cost per case and margin by SKU and channel are shown.
- Given twenty standard reports (stock, barrels, production, cost of goods, sales, receivables, tax), when any loads on a year of data, then it renders in under 2 seconds and exports to CSV.
- Given a plain-language question, when asked, then the answer is a table with the rows it used.

### F14. Agents
Reconciler (POS to stock, counts to stock, product to accounting), Close (runs the checklist, drafts the reports, explains flagged lines), Capture (speech, supplier invoice PDFs and emailed POs into draft events).
- Given an agent result, when it is shown, then it is a draft naming the agent, the source and the rows used, with approve, edit and reject.
- Given an agent, when it acts, then it never files, pays, sends, or posts to a closed period.
- Given a number in an agent's answer, when shown, then it came from a ledger query, not model arithmetic.

**Ask: chat with your distillery (D-026).** A chat screen in the app where anyone in the company asks in plain words ("what's in FV-3?", "which barrels turn two this month?") and gets an answer from the ledger. It uses the same tools as the MCP server, run as the person asking, with their role.
- Given a question, when it is answered, then every lookup it made shows as a chip above the answer, and every number comes from one of those lookups.
- Given a question that would change something ("log FV-2 at 1.010"), when it is answered, then nothing is posted; the change shows as a card with the facts in the distillery's words and a Post button, and posts as the person only when they tap it.
- Given a posted card, when the person taps Undo, then each entry it made is reversed and both stay in the ledger.
- Given a company with no AI key, when anyone opens the app, then Ask does not appear anywhere and /app/ask goes to Connect AI (D-035).
- ✨ Delight: The empty screen offers four questions written from this distillery's own tanks and drafts ("How's FV-4 doing?"), not generic examples.
  - Given a fermenter on day 6 and three drafts waiting, when Ask opens, then the first question names that fermenter and one names the three drafts.
- ✨ Delight: Speak a question or a reading and it is asked as soon as you stop talking, for wet or gloved hands on the floor.
  - Given a phone that supports speech, when Grant says "FV-2, gravity 1.010, 82 degrees", then a card to log that reading appears without a tap on Send.
- ✨ Delight: The conversation stays on the device until "New question", so a half-finished thread survives a pocketed phone.
  - Given a conversation, when the page is reloaded, then it is still there, with posted cards still showing Posted.

**Ask on the company's own AI account (D-028).** An owner connects the company's own Claude or ChatGPT account on Connect AI by pasting an API key once; Ask questions bill to that account. Neither provider lets a hosted app sign in and receive a key, so there is no sign-in button. Any other assistant (Grok, Muse, one the team built) connects over MCP on its own plan.
- Given an owner pastes a key, when Proofline checks it with the provider and it is refused, then nothing is stored and the box says the key was refused.
- Given a company with a connected key, when anyone asks, then Ask answers with that provider and the badge names it.
- Given a Claude key pasted into the ChatGPT box, when connected, then it is refused before any call.
- Given a stored key, when the database is read, then only a sealed value and the last four characters are there.

**Made for your AI, with a walkthrough and help always in reach (D-035).** Proofline is run by talking to an AI assistant. Until a person has AI hooked up (Ask on the company's key, or their own assistant connected with the connector), every app page says Proofline won't work the way it's meant to and links to Connect AI, where the connector comes first. New people get a short illustrated walkthrough, and a Help button sits in the corner of every page.
- Given someone with no AI, when they open any app page except Connect AI, then a banner says Proofline won't work as intended until they hook up their AI, with a button to Connect AI.
- Given someone whose assistant signed in with the connector, when they open the app, then the banner is gone.
- Given someone who has never finished the walkthrough, when they first reach the app, then it opens; when they finish or skip it, then it does not open by itself again, on any device.
- Given any app page, when someone taps Help in the corner, then they can take the tour again, read the guide, hook up their AI (until they have) or email a person.
- ✨ Delight: The walkthrough knows where you are: in the sample distillery it says everything is made up and safe to poke at, and once your AI is connected its AI card says so instead of asking.

### F15. Admin, export and API
- Roles, unlimited users, audit log of every write and export.
- Given any plan, when the owner requests an export, then the full event log and every projection download as CSV or JSON, also for 12 months after cancelling.
- Public API (OpenAPI) and an MCP server over the same operations; keys scoped by role and read or write; writes can be limited to drafts.

### F16. Breweries (second segment)
The beer production model and the 5130.9 and beer excise forms on the same ledger, then the Ekos migration path (brewery offer in `offer-breweries.md`). Detailed when distilleries are running.

## Key screens and flows
- **Home page** (F1) from `landing.md`.
- **Floor app** (phone, dark, high contrast): today's vessels and barrels; scan a QR to act; mash checklist; still run with cuts; gauge; barrel fill, regauge, dump; bottling run; count. An outbox count shows unsent entries.
- **Warehouse** (desk): barrels by rack, age, spirit, proof gallons.
- **Period close** (desk): the four report drafts, the checklist, any line opening its events, the filing packet.
- **Sales**: accounts, orders, pick list, invoices; distributor portal.
- **Sync status**: every QuickBooks and Square item with its state.
- **Agent inbox**: drafts to approve.
- **Ask**: chat with the distillery's records; changes come back as cards to tap (D-026). In the middle of the phone bar, only once the company has AI connected; until then that place is Add AI (D-035).
- **Walkthrough and Help**: six cards on first visit; a Help button in the corner of every app page (D-035).
- Interaction reference: the brewery prototypes in `docs/ideas/ekos-replacement/*/prototype/index.html` (floor app, traced lines, agent drafts).

## Data kept
- The event ledger, every projection, filings and filing packets: kept for the life of the account. TTB requires records be kept at least three years `(verify the exact retention rule for DSPs)`.
- Files (photos, PDFs, packets, exports) in R2.
- After cancelling: read-only access and full export for 12 months, then deletion `(confirm against the retention rule)`.
- Customer data is never used to train models.

## How it makes money
- **Who pays:** the distillery owner, one subscription per organization. Every feature in every plan; unlimited users.
- **Trial:** 7 days free with the card taken at the start, in an embedded checkout; read-only (never deleted) if the trial is cancelled or the card fails. The sample distillery is always free (D-038).
- **Founding Distillery membership:** half of the size tier from the first month, locked three years; includes reproduced reports before cutover, cutover done with Rob, free bookkeeper seat, barrel labels on day one. Proof Guarantee as written in `offer.md` (full refund if the last filed reports can't be reproduced with every difference explained within 14 days of complete data).
- **Founding cap:** ten paying distilleries. A place is taken when checkout completes with a card and freed if the trial ends unpaid (D-041).
- **Full price** (after the ten): $150, $300, $500 and $800 a month for the same four sizes.
- **The friend:** free, as a design partner (D-007).
- Payments on invoices at Stripe cost. No add-ons, no setup fee.
- **Plans in `src/billing/plans.ts`** (all prices to decide): `founding-1` under 5,000 PG, `founding-2` 5,000 to 25,000, `founding-3` 25,000 to 100,000, `founding-4` over 100,000. Each unlocks the whole product; the plan only sets the price. The kit's free plan stays as the state before payment (sample distillery only).

## Non-functional
- **Performance:** under 200 ms on the device; server write p95 under 500 ms; sync of 500 events under 10 seconds; reports under 2 seconds on a year of data; full export of a 5-year ledger under 5 minutes.
- **Offline:** a 12-hour shift and 500 events with no connection.
- **Availability and restore:** 99.9% a month; restore any organization to any minute in the last 30 days `(depends on the ledger storage decision, D-004)`.
- **Security:** role checked on every route; every write and export logged; API keys scoped; secrets in `.dev.vars` and Worker secrets.
- **Privacy:** tenant isolation per organization; no training on customer data.
- **Accessibility:** WCAG 2.1 AA on desk screens; floor app touch targets at least 48 px, high contrast, usable with gloves.

## How we know it works
- The friend closes a real month on the product, and the drafted reports match what they would have filed, or every difference traces to a named cause.
- Month-end time for the friend, before and after (target: one afternoon).
- A new floor user logs a mash and still run in under 5 minutes of screen time, offline.
- Ledger property tests: for random event sequences, conservation holds and projections equal a full replay.
- 10 paying founding distilleries.

## Risks
1. **A wrong tax number.** Spirits gauging and three-account reports. Response: gauging tables as data with golden tests; DSP consultant review before anyone files; a person approves every filing; clear terms.
2. **Whole product, solo.** Response: build order follows what the friend needs to run real operations; each sprint is usable on its own.
3. **Small, shrinking market.** 2,131 craft distillers, down 6.6%. Response: breweries second on the same ledger.
4. **Friend's data.** Their current system's exports may be too thin to replay a month. Fallback: two weeks of double entry before cutover.
5. **Ledger storage.** D1 versus a Durable Object per organization (D-004).
6. **Partner-gated integrations.** QuickBooks Online production review at Intuit; Square is self-serve.

## Open questions
| Question | Owner |
| --- | --- |
| Product name: Rescuer's ideas in `docs/ideas/ekos-replacement/names.md` (pick Proofline, backup Bondhouse); trademark and domain unchecked | Rob |
| The friend's annual proof gallons (sets their tier and test data volume) | Rob (ask the friend) |
| What the friend's Ekos account can export (transactions, barrels, TTB reports) | Rob (ask the friend), Claude checks the files |
| Prices and proof-gallon tier boundaries; founding seat limit; founding end date | Rob, later |
| Guarantee terms as written in `offer.md` | Rob |
| Which DSP compliance consultant reviews the mapping, and when | Rob |
| Machine-readable source for the TTB Gauging Manual tables | Claude (research in sprint 4) |
| Excise return filing frequency rules for small DSPs | Claude (research in sprint 7) |
| Record retention period for DSP records | Claude (research in sprint 7) |
| The friend's story for the landing page, with permission | Rob |
| Hawaii liquor reporting (state and county) for the friend | Claude (research), Rob confirms with the friend |
