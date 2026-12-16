# Notes: Dreamy prototype, distilleries

Open `prototype/index.html` straight from disk. It's one file with inline CSS and JS, system fonts and no network requests. Sample Distilling Co., the other producers (Kiawe Hollow Distillers, Blue Hour Spirits, Makana Cider Works), Ledgerline Books, Leeward Grain Supply, the barrels and every figure are made up. The product name is "[Product]". The brewery version is in `breweries/`.

## How I read the brief
- **Main user:** the distillery owner who files their own TTB reports. They open the app in the first week of December to clear November before the 15th. So the owner's inbox is the default view, and the bookkeeper's list of producers is a second view behind a tab (plain hash names `#owner` and `#bookkeeper`).
- **Look:** I kept the brewery version's ledger desk: warm paper, ink, serif headings, tabular mono figures. Copper (the pot still) is the one accent and means approve. Cask amber means an exception, leaf green means cleared, slate means filed.
- **Signature:** the header shows how spirit moves through the plant: Production, Storage and Processing balances in proof gallons, each with its report number (5110.40, .11, .28), then a copper "Removed taxpaid" cell with the 5000.24 excise and the year's count against the 100,000 PG reduced-rate limit. Approving drafts updates these balances in place, with a delta chip (for example "-5.72 Barrel 218").
- **The rule** "Agents never file, pay or send. They write drafts. You approve each one, and you file in Pay.gov." sits under the header. The email, the approved state and the bookkeeper view say it again.
- **Days until the 15th:** uses a fixed sample date (Mon, Dec 7, 2026), so it shows 8 days whatever day the page is opened.

## What it does
1. **Four agent cards.** Each shows its source files, an expandable "Rows used" table with the rows that matter highlighted, a proposed change, and Approve, Edit (values change in place, with a range check) and Reject.
   - **Reconciler:** "Tasting room sold 14 bottles of Barrel Select on Square; case goods show 12 removed". The own-shop sales match (9 and 9). The fix records 2 bottles as removed taxpaid on Nov 21. That is 0.36 PG (750 mL is 0.198129 wine gallons, at 92 proof), and it adds to November excise.
   - **Capture:** a grain invoice PDF made into a receipt. Two lines are marked: a barley price above the last order, and inter-island freight with no account yet.
   - **Warehouse:** "Barrel 218 lost 9% on regauge, twice the average for its age". A bar chart compares it with the six barrels filled the same week (average 4.5%). There is a choice between "Accept the regauge" and "Recheck before accepting". Editing the regauge value redraws the chart, the rows and the loss.
   - **Close:** the 5110.11 storage report draft with one flagged line, storage losses. A chart compares it with the prior six months. The losses follow the Warehouse card until you edit them.
2. **The flip:** approving the last card turns the month to "Ready to close". A stamp lands, the three reports (5110.40, 5110.11, 5110.28) come in as attachments, and the 5000.24 line shows the excise. The "November reports" side list goes from "Waiting on Reconciler" and similar to "Attached".
3. **The approval email:** "November is ready to close. 2 exceptions, both explained. Estimated excise $2,194.45. Approve?" The excise is 812.76 PG removed taxpaid × $2.70, computed live from the edits and approvals. Each exception's explanation is listed. When the owner approves, the email shows that a person files and pays in Pay.gov. "Mark as filed in Pay.gov" then moves the month to filed. Rejecting a card changes the exception line ("1 returned to an agent to redo").
4. **Bookkeeper view:** Ledgerline Books with four producers (three distilleries and one cidery on 5120.17), each with its reports, November state, drafts waiting and estimated excise, plus the total. Sample Distilling Co.'s row follows the owner view live. Its detail opens the inbox, and the others show a one-line status. It mentions the free bookkeeper seat from `offer.md`. There is no other marketing copy and no testimonials.

## What I skipped
- Any landing-page copy beyond the free bookkeeper seat.
- Rendering the TTB forms line by line. The reports appear as attachments.
- Sign-in, real email, the Pay.gov step, undo of an approval (mentioned but not built), and inboxes for the other producers.
- Hawaii state liquor reporting.
- Everything in `later.md`.
- The design-taste-frontend gate scripts. They're built for marketing pages, so I followed interface-design for the build and the copy-tells list for the words, as the brewery version did.
- Gauging temperature correction: the proof figures are taken as already true proof.

## What's next
- Show it to Rob's friend. Does the order of the cards match how they close a month in Ekos today? Is the three-account header the number they look at first?
- Render the 5110.11 draft with each line opening its entries. That is the core promise in `offer.md`.
- Check the treatment of taxpaid removals, storage losses and excise rounding with a TTB consultant before any real figures go in. Note that 5000.24 filing frequency depends on liability, and this prototype shows it as monthly.
- Decide whether owners who do their own books want the approval email at all, or just the in-app flip.

## Smoke test
`/tmp/smoke-d2/smoke-d2.js` (Playwright, Chromium, file:// URL, deviceScaleFactor 1, at 1440x900, 1024x800 and 390x844). Result: **PASS**.

What it checked:
- the `claude:search` meta comes right after the title, and there are no em dashes
- 4 drafts load, the month starts with exceptions, the rule is shown, and the header reads 8 days
- the rows table expands
- an inline edit (barley price to $38) is saved, tagged "Edited by you", and flows into the receipt total
- approving all four flips the month to ready to close, with the stamp and 3 reports attached
- the excise matches the taxpaid removals calculation
- the email text is exact, and the owner's Approve shows the Pay.gov note and marks the month approved for filing
- the bookkeeper view shows 4 producers, with Sample's state carried over and a producer's detail opening, and you can go back to the owner view
- no sideways scroll at 390 or 1024, before and after the flip and in the bookkeeper view
- no console or page errors, no dialogs, no network requests

I looked at the screenshots and fixed:
- the average label overlapping the November bar in the Close chart
- the mobile account strip, which was four stacked rows and is now a 2×2 grid
- a stray separator dot on phones
- an exception line that began with a numeral
