# Plan

> Dec 17, 2026: Rob asked for the whole Dreamy build at v0.9 in one go (D-011). Items built are marked done; partial ones say what is missing.

The whole product, built in order, with no phase gates (Rob, Dec 16, 2026). Each sprint ends with something Rob and his friend can click. Order: first what earns money, then what the friend needs to run real operations, then what replaces their other systems. Spec: `docs/spec.md`. Decisions: `docs/decisions.md`.

Status: todo · doing · done · blocked.

## Sprint 1: Landing page and founding membership
Goal: the pitch is live and the friend can pay. → F1, D-002, D-003
Needs: Rob's choices on price and name (placeholders until then; the friend is free and needs no checkout). Status: todo
- [x] P-001 · Home page shows the `landing.md` copy in order (hero, person, problem, pain, solution, ask, FAQ) · done
  - Given a visitor, when the home page loads, then each `landing.md` section appears in order and Story and Struggle are absent.
- [x] P-002 · Founding plans in `src/billing/plans.ts` with Stripe prices · done
  - Given the pricing section, when it renders, then four founding tiers show their name, price, period and features.
- [x] P-003 · Account page states the founding price lock and its end date · done
  - Given a founding member, when they open the account page, then it shows "Price locked until <date>".
- [x] P-005 · 7-day trial with the card at the start, embedded checkout, billing per company, read-only when lapsed · done (→ D-038)
  - Given a new distillery, when the owner picks a size and adds a card, then the trial starts and nothing is charged for 7 days.
  - Given a cancelled trial, when anyone logs work, then it is refused and everything stays readable.
- [x] P-006 · Admin area for Rob: overview, comp, extend trial, change size, invites · done (→ D-039)
  - Given an address outside ADMIN_EMAILS, when it opens /admin, then it gets a 404.
  - Given an invite with a 30-day trial, when that address sets up a distillery and picks a size, then the trial runs 30 days.
  - Given a free invite, when that address sets up a distillery, then the company is comped and skips checkout.
- [x] P-007 · Founding price capped at ten paying distilleries, full price after, live count on the site · done (→ D-041)
  - Given one place left, when two distilleries open checkout at once, then only one gets the founding price.
  - Given a trial that ends unpaid, when Stripe closes the subscription, then the place is free again.
- [x] P-004 · App name and placeholder product name in one place · done
  - Given the name changes, when one config value is edited, then every page shows the new name.

## Sprint 2: Ledger core and the sample distillery
Goal: the event ledger exists and a sample distillery renders from it. → F3 (server side), F2 sample, D-004
Needs: nothing. Status: todo
- [x] P-010 · Event model, units and idempotency in `src/core/ledger` · done
  - Given an event posted twice with one id, when both arrive, then one event is stored.
- [x] P-011 · Reversal events · done
  - Given an entry, when its author reverses it, then a reversal is stored and the original stays in history.
- [x] P-012 · Conservation check per vessel, account and period · done
  - Given events that overdraw a tank, when projections update, then a conservation exception is listed.
- [ ] P-013 · Ledger property tests: projections equal full replay · todo
  - Given 1,000 random event sequences, when replayed, then conservation holds and projections match.
- [x] P-014 · Sample distillery seeded on first sign-in · done
  - Given a new owner with no site, when the dashboard loads, then a sample distillery with a mash fermenting, barrels aging and a month to close appears.

## Sprint 3: Setup and labels
Goal: the friend's real distillery is set up and labelled. → F2
Needs: the friend's site details. Status: todo
- [x] P-020 · DSP site with registry number and its three TTB accounts · done
  - Given an owner, when they add a DSP site, then production, storage and processing accounts exist for it.
- [x] P-021 · Locations: fermenters, stills, tanks, racks · done
  - Given a site, when a location is added, then it appears in the vessel list.
- [ ] P-022 · Items and lots; receiving with supplier lot codes · doing (supplier bills captured; no lot codes yet)
  - Given a receipt, when quantities and lot codes are confirmed, then lots are created and stock rises.
- [x] P-023 · Printable QR labels for every location and barrel · done
  - Given locations, when the owner prints labels, then a printable sheet has one QR per location.
- [x] P-024 · Roles and unlimited users · done
  - Given an owner, when they invite a distiller, then the distiller can sign in with the floor role.

## Sprint 4: Floor app and gauging
Goal: the distiller logs a mash, a still run and gauges on a phone, offline. → F3 (device), F4, F5
Needs: a source for the TTB Gauging Manual tables. Status: todo
- [x] P-030 · Installable floor app shell with local store and outbox · done (D-045; not yet tried on a real iPhone or Android)
  - Given airplane mode, when 500 events are entered, then each shows at once and all sync within 10 seconds of reconnecting.
- [x] P-031 · Gauging tables as dated data; proof gallon calculation · done
  - Given wine gallons, observed proof and temperature, when gauged, then proof gallons match the table's golden cases.
- [ ] P-032 · Mash from a recipe with a step checklist and lot deduction · doing (mash recorded; no recipe checklist or lot deduction)
  - Given a recipe, when a mash starts, then a batch with steps and targets is created and scanned grain lots deducted.
- [x] P-033 · Still run with heads, hearts, tails and feints · done
  - Given a run, when cuts are recorded with volume and proof, then proof gallons per cut are computed and hearts post to production.
- [x] P-034 · Readings typed or spoken · done
  - Given "fermenter 3, gravity 1.010, 82 degrees", when parsed, then a reading posts to fermenter 3.
- [x] P-035 · Undo on the floor · done
  - Given my own entry, when I tap undo, then a reversal posts and the entry shows struck through.

## Sprint 5: Barrels and warehouse
Goal: every barrel is in the system with its history. → F6
Needs: nothing. Status: todo
- [x] P-040 · Barrel fill by scan (production to storage) · done
  - Given hearts in production, when a barrel is scanned and filled, then proof gallons move to storage with fill date, entry proof and rack.
- [x] P-041 · Regauge and dump (storage to processing) · done
  - Given a barrel, when regauged, then the difference posts as a storage loss or gain; when dumped, its proof gallons move to processing.
- [x] P-042 · Warehouse view by rack, age, spirit · done
  - Given barrels, when the warehouse opens, then each shows age, location, last gauge and proof gallons, filterable.
- [x] P-044 · ✨ "Turning 2 this month" barrel list · done
  - Given barrels filled about two years ago, when the warehouse opens that month, then they are listed. → D-006
- [x] P-043 · Barrel import from a spreadsheet · done (D-043)
  - Given the friend's barrel spreadsheet, when imported, then each barrel lands as opening events and unmatched rows are listed.

## Sprint 6: Processing and bottling
Goal: blends, proofing and bottling runs make case goods. → F7
Needs: nothing. Status: todo
- [ ] P-050 · Blend and proof down · doing (move to processing; no blend screen)
  - Given spirits in processing, when blended and proofed, then the result's proof gallons follow from its inputs.
- [x] P-051 · Bottling run to case goods lots · done
  - Given a bottling run, when units by SKU are recorded, then case goods lots exist and yield and loss are shown.
- [ ] P-052 · After bottling, show yield against target and cost per case · todo
  - Given a posted bottling run, when the next screen loads, then yield against target and cost per case are shown.

## Sprint 7: Compliance engine and period close
Goal: the friend closes a month and gets the four report drafts with traced lines. → F8, D-005
Needs: a DSP compliance consultant for the mapping review before anyone files. Status: todo
- [ ] P-060 · Form line mapping tables per form version (5110.40, 5110.11, 5110.28, 5000.24) · doing (exact lines built, D-042; expert review pending)
  - Given golden event sets, when drafts compute, then every line equals the hand-checked value.
- [x] P-061 · Period dashboard with live drafts; every line opens its events · done
  - Given an open period, when a line is clicked, then the events behind it are listed and sum to the line.
- [x] P-062 · Close checklist and refusal with open exceptions · done
  - Given an open exception, when close is tried, then it is refused with the list to clear.
- [x] P-063 · Filing packet and submitted status · done
  - Given a clear checklist, when closed, then events lock and the packet (facsimile, Pay.gov field order, events per line) is stored.
- [x] P-064 · Prior-period flags · done
  - Given a line twice its six-period average, when the draft loads, then it is flagged with the comparison.
- [x] P-066 · ✨ Copy button per field in Pay.gov order on the filing packet · done
  - Given a closed period, when the packet opens, then each field has a copy button in Pay.gov order. → D-006
- [x] P-067 · ✨ Countdown to the 15th with what's left to close · done
  - Given an open prior period on the 10th, when the dashboard loads, then it shows the days left and the open items. → D-006
- [x] P-065 · Tax rates, thresholds and retention as dated data · done
  - Given a rate change date, when a period after it computes, then the new rate applies.

## Sprint 8: Migration and proof before cutover
Goal: the friend's last filed month is reproduced from their data; they cut over. → F9
Needs: the friend's Ekos exports and last filed reports (ask early; they decide whether the replay works). Status: todo
- [x] P-070 · Migration agent builds an import plan (matched, unmatched, conflicting) · done (D-043; tested on made-up files, no real Ekos export seen yet)
  - Given the friend's files, when the agent runs, then every row is in one of the three lists.
- [x] P-071 · Replay the last filed month and diff against the filed reports · done (D-043)
  - Given opening balances and that month's transactions, when replayed, then each line is compared and each difference has a cause.
- [x] P-072 · Cutover checklist at a month boundary · done (D-043)
  - Given the diff is explained, when the owner starts cutover, then opening events post and the old system is marked read-only in the checklist.

## Sprint 9: Sales and distributors
Goal: orders, invoices and taxpaid removals. → F10
Needs: nothing. Status: todo
- [x] P-080 · Customer accounts and price lists · done (D-046)
- [x] P-081 · Orders reserve stock by lot, oldest first · done (D-046)
  - Given an order, when entered, then stock is reserved by lot, oldest first unless overridden.
- [x] P-082 · Delivery creates the invoice and the taxpaid removal · done (D-046)
  - Given a delivered order, when invoiced, then the removal appears on the excise draft.
- [ ] P-083 · Distributor ordering portal · todo
  - Given a distributor, when they sign in, then they see only their products, prices and quantities.

## Sprint 10: QuickBooks Online
Goal: no retyping into QuickBooks. → F12
Needs: an Intuit developer app. Status: todo
- [ ] P-090 · Chart of accounts mapping, confirmed once · doing (built and shipped switched off, D-047; needs the developer app and a sandbox run)
- [ ] P-091 · Invoices, receipts, cost of goods and excise accruals sync, idempotent · doing (built and shipped switched off, D-047; needs the developer app and a sandbox run)
  - Given an entry sent twice, when QuickBooks receives it, then it appears once.
- [ ] P-092 · Sync status screen with plain-word failures and fixes · doing (built and shipped switched off, D-047; needs the developer app and a sandbox run)
  - Given a failed sync, when the screen opens, then the reason and the fix are shown.

## Sprint 11: Tasting room on Square
Goal: tasting-room sales deplete stock within minutes. → F11
Needs: a Square developer app. Status: todo
- [ ] P-100 · Self-serve Square connect with proposed item mapping · doing (built and shipped switched off, D-047; needs the developer app and a sandbox run)
- [ ] P-101 · Sales deplete case goods or pours within 5 minutes · doing (built and shipped switched off, D-047; needs the developer app and a sandbox run)
  - Given a bottle sold on Square, when the sale arrives, then case goods fall within 5 minutes.
- [ ] P-102 · Bond to tasting room move posts a taxpaid removal · doing (built and shipped switched off, D-047; needs the developer app and a sandbox run)

## Sprint 12: Costing, reports and the question box
Goal: cost per case, margins and twenty standard reports. → F13
Status: todo
- [x] P-110 · Cost per batch, barrel, blend and case; margin by SKU and channel · done (D-046)
- [ ] P-111 · Twenty standard reports with filters, saved views and CSV · todo
  - Given a year of data, when any report loads, then it renders in under 2 seconds.
- [ ] P-112 · Question box answers with a table and the rows used · todo

## Sprint 13: Agents
Goal: the back office runs itself and a person approves. → F14
Status: todo
- [x] P-120 · Agent inbox: drafts with source, rows used, approve, edit, reject · done
- [x] P-121 · Reconciler: POS to stock, counts to stock, product to accounting · done
- [x] P-122 · Close agent: runs the checklist and explains flagged lines · done
- [ ] P-123 · Capture: supplier invoice PDFs and speech into draft events · doing (typed supplier invoices; no PDFs)
  - Given an agent, when it acts, then it writes a draft and never files, pays, sends or posts to a closed period.
- [x] P-143 · Ask: chat with your distillery over the MCP tools, streamed, Claude Opus 5.5 · done (→ D-026)
  - Given a question, when answered, then each lookup shows as a chip and numbers come from those lookups.
- [x] P-144 · Ask: changes come back as cards; Post runs them as the person, Undo reverses them · done (→ D-026)
  - Given a card, when nobody taps Post, then nothing is in the ledger.
- [x] P-145 · Ask: practice mode with no Claude key (keyword lookups, spoken readings to cards) · done (→ D-026), removed by D-035
- [x] P-146 · ✨ Ask: starter questions written from this distillery's tanks and drafts · done (→ D-027)
- [x] P-147 · ✨ Ask: speak and it asks when you stop talking · done (→ D-027)
- [x] P-148 · ✨ Ask: the conversation stays on the device until New question · done (→ D-027)
- [ ] P-149 · Ask: try it with Grant on the sample company's own key · todo (an owner connects a key on Connect AI)
- [x] P-150 · Connect AI: each company pastes its own Claude or ChatGPT key; checked, sealed, used by Ask · done (→ D-028)
  - Given a refused key, when connected, then nothing is stored.
- [x] P-151 · Ask: answers with ChatGPT (Responses API, gpt-6.2-sol) when that is the company's choice · done (→ D-028)
- [x] P-152 · Connect AI: built-in Ask and bring-your-own MCP shown as two clear options · done (→ D-028)
- [ ] P-153 · Connect AI: one-click OpenRouter sign-in (OAuth PKCE returns a key) · todo (waiting on Rob's pick)
  - Given an owner taps Sign in with OpenRouter, when they approve, then the company is connected without pasting a key.
- [x] P-154 · Ask only shows when the company has AI connected; no practice mode · done (→ D-035)
  - Given a company with no AI key, when anyone opens the app, then there is no Ask in the nav or phone bar and /app/ask goes to Connect AI.
- [x] P-155 · "Hook up your AI" banner on every app page, welcome steps, Help note and landing band, until the person has AI · done (→ D-035)
  - Given someone with no key and no connected assistant, when they open any app page except Connect AI, then the banner says Proofline won't work as intended until they hook up their AI.
- [x] P-156 · First-run walkthrough: six illustrated cards, remembered per person, reopen from Help or /app?tour=1 · done (→ D-035)
  - Given someone who has never finished the tour, when they reach the app, then it opens; given they finished or skipped it, when they come back, then it doesn't.
- [x] P-157 · Help button in the corner of every app page: tour, guide, hook up your AI, email · done (→ D-035)
- [x] P-158 · Real support email (rob@bigwave.style) in place of hello@proofline.example · done (→ D-036)

## Sprint 14: Admin, export, API and self-serve
Goal: the product stands on its own for founding distilleries two to ten. → F15
Status: todo
- [x] P-130 · Full export of events and projections, also after cancelling · done (D-044)
- [ ] P-131 · Audit log of every write and export · todo
- [ ] P-132 · Public API with OpenAPI and scoped keys · todo
- [x] P-133 · MCP server over the same operations · done (→ D-021, D-022)
- [ ] P-134 · Free DSP report checker on the website · todo
- [ ] P-135 · Planning board: vessels on a timeline, drag to reschedule, shortage flags · todo

## Sprint 15: Breweries
Goal: the second segment on the same ledger. → F16
Status: todo
- [ ] P-140 · Beer production model and 5130.9 / beer excise mapping · todo
- [ ] P-141 · Ekos import and proof before cutover for breweries · todo
- [ ] P-142 · Brewery landing page from `landing-breweries.md` · todo

## Found on Dec 25, 2026, not planned yet
- [ ] P-150 · Clock times show in Hawaii time for every distillery; use each facility's own time zone · todo (days and TTB months follow the phone's calendar already, D-045)
- [ ] P-151 · Try the offline floor on a real iPhone and Android · todo
- [ ] P-152 · Delete a cancelled company's records after 12 months, as the privacy page says · todo (nothing is due before Dec 2027)
