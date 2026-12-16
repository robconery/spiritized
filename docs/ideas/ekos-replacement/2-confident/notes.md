# Notes: prototype 2, Confident (distilleries)

File: `prototype/index.html`. One page, inline CSS and JS, system fonts, no network. Open it straight from disk. Rebuilt Dec 16, 2026 from the brewery version in `breweries/prototype/`, keeping its architecture and look.

## How I read the brief
- The point is still proof: the still house, the barrels and the three TTB reports agree because they all come from one append-only ledger. Nothing is stored as a total. Every account balance, report line, barrel's proof gallons and checklist state is summed from one event list each time it renders.
- Floor and desk side by side, as before: a phone frame (dark rickhouse colors, big targets) and the November close on light ledger paper, joined by the "ledger sync" wire. On narrow screens they stack.
- Distillery domain: three accounts (production, storage, processing), each with its own report draft (5110.40, 5110.11, 5110.28). Proof gallons = wine gallons x proof / 100. Gauges with a temperature use a simple correction (0.25 proof per °F over 60), labelled "simplified gauging for the prototype" on screen.
- The moment of delight works as briefed: go offline, scan a barrel, fill it from the hearts, watch the outbox count, go back online. The entry flies to the desk, the desk switches to the storage report, and line 2 "Entered into storage" flashes with a `+66.3` badge. Production line 5 moves by the same amount, and the account strip shows it moving between the two cards.
- Sample Distilling Co.: 4 fermenters, a still, whiskey and rum receivers, a feints tank, 2 proofing tanks, 21 barrels on Nov 1, 6 filled and 3 dumped in November (24 on hand), 6 empty barrels ready. A month of events: opening balances, 4 still runs (12 cuts), fills, regauges (one loss, one gain), dumps, a transfer of white rum straight to processing, 3 bottling runs, distributor pickups, Square batches, breakage and the month-end inventory. Each account balances: opening + in = out + losses + on hand, shown under every report.

## What's in it
- **Floor, Today:** 4 due tasks (still run 47, fill barrels, regauge SD-0308, gauge PT-1), every vessel with its level and reading, and a rickhouse card.
- **Floor, still run:** FV2 wash charged (190.4 PG). Heads, hearts and tails in order, each with wine gallons and proof steppers and the proof gallons worked out live. A cut bar fills by cut. Hearts post to production line 2 and the whiskey receiver; heads and tails post to line 2 and out on line 7 to the feints tank. Each recorded cut has undo.
- **Floor, barrels:** Fill, Regauge, Dump. A big "Scan a barrel" button shows a short viewfinder and picks the next empty barrel, the next one due for regauge, or the oldest barrel. Or pick from the list.
  - Fill: entry proof, wine gallons, rack. Production to storage (5110.40 line 5, 5110.11 line 2, barrels filled +1).
  - Regauge: wine gallons, observed proof, temperature. The difference against book posts as a storage loss (line 9) or gain (line 4).
  - Dump: the same gauge, then storage to processing (5110.11 line 6, 5110.28 line 2) into PT-1 or PT-2, with any difference as a storage loss first.
  - Each barrel shows its head as a stencilled oak barrel end, facts, and its own ledger history.
- **Floor, gauge:** receivers, feints and proofing tanks. A difference posts as a loss or gain on that vessel's account. Gauging PT-1 clears one of the desk exceptions.
- **Offline toggle** with outbox badge and banner; entries fly to the desk on reconnect, the affected lines flash and show their change, the report tab gets a dot.
- **Undo** posts a reversal. Nothing is deleted: the original is struck through and tagged "reversed by #" on the desk.
- **Desk:** the 4-step checklist (counts posted, exceptions cleared with one-click fixes, conservation per account, regauges done), the three account balances with the transfers between them (each transfer opens its line), report tabs with 9 to 12 lines each, the ledger feed, and "Close November". Every line opens a panel of its events (date, event, barrel or vessel, proof gallons, recorded by person and device). Computed lines show their formula. Transfer lines show the matching line on the other report and whether they agree. Line 12 opens the barrel register, which adds up to line 10. A conservation panel shows each account's identity and checks it against the receivers, the barrels, the proofing tanks and the case count.
- Marketing copy is one line from `landing.md` in the top bar. No testimonials, no customer names. The product is "[Product]".

## What I skipped or changed
- **Line numbers are mine, styled after the real forms.** "Line numbers simplified for the prototype" is said once under the report. A TTB consultant needs to map the real 5110.40, 5110.11 and 5110.28 lines, by kind of spirits, before any real use. 5000.24 (excise) is not drafted.
- **Feints are treated as leaving the production account** (out on line 7) and are not charged back in. Real treatment of heads, tails and redistillation needs the consultant.
- Wash is not in proof gallons; fermenters only show gallons and ABV. No mash bills, grain lots, cooperage purchasing or case goods detail (see `later.md`).
- The temperature correction is a straight line, not the TTB gauging tables. Cuts and fills take true proof directly.
- One spirits kind per barrel (whiskey or rum), one fill proof (125). Fills from the rum receiver are not offered (it is empty).
- No real QR scanning. Times on the floor are simulated (Nov 30, from 07:04). Nothing is saved; "Reset sample data" starts over.
- Edge cases are loose: undoing a fill after that barrel was regauged or dumped is not blocked.

## What's next
- Show it to the friend and one other distiller: is the line panel what they would check before signing, and does the barrel flow match how they gauge (dip vs weight, entry proof)?
- Ask the friend for their Ekos export and last filed 5110s; reproduce one month in this model.
- Get the real line mapping and Hawaii state reporting from a DSP compliance consultant.
- Decide what undo means after close (reverse into December, or reopen with a reason).
- Weight gauging for barrels, the TTB tables as data, and a printable draft.

## Smoke test
`/tmp/smoke-c2.js` (Playwright, Chromium, 1440x1000, 1024x900 and 390x844, deviceScaleFactor 1). **Pass: 35 checks, no console errors, no page errors, no network requests.**
It checked: the claude:search meta follows the title; 10 vessels render; storage line 10 equals the barrel register (1487.7) and 24 barrels are on hand. A still run adds 173.2 PG to production line 2 and the hearts (139.2) to production on hand. Offline, a scanned fill queues 1 entry and the desk stays the same; back online, storage line 2 rises by 66.3, the desk switches to storage, the line flashes with a +66.3 badge. Regauge scan picks SD-0308 and posts a 1.4 PG storage loss. A dump moves 59.7 PG from storage to processing and storage still equals the barrel register. The line 2 panel lists all 7 fills with the device. Undo posts a reversal and the feed shows the tag. Matching the Square batch on the desk and gauging PT-1 on the floor bring the checklist to 4 of 4, and the period closes. No sideways scroll at 390 (also with the panel open) or 1024; the panel header is visible on a phone.
I looked at the screenshots and fixed: cramped account cards (moved the account strip to its own full-width band), the barrel head picking up the `.empty` box style through a class clash, cut step numbers not centred, the form keeping stale regauge inputs after a fill (crash on render), the line panel opening off screen when the page was scrolled (now fixed to the viewport), lists keeping their scroll after posting, and truncated barrel rows.
