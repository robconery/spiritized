# Notes: Dreamy prototype

Open `prototype/index.html` straight from disk. One file, inline CSS and JS, system fonts, no network requests. All breweries, the bookkeeping firm (Ledgerline Books), suppliers and figures are made up.

## How I read the brief
- The person using it is the outside bookkeeper at month-end, with several brewery clients. The job is "clear the drafts, close the month". So the screen leads with the agent inbox for one brewery, with the client list beside it as the console.
- The feel is a bookkeeper's ledger desk: warm paper ground, ink text, serif headings, all figures in tabular mono. Copper is the one accent and it means "approve". Amber means exception, hop green means cleared, slate means filed.
- Signature details: drafts look like paper slips; an exception slip has an amber notch; the Close draft shows March losses against the prior six periods as a small bar chart with the average line; clearing the last draft lands a "Ready to close, TTB draft attached" stamp on the brewery header.
- The rule "Agents never file, pay or send. They write drafts. A person approves each one." sits under every brewery header. The email and the approved state repeat that filing and paying happen in Pay.gov, by a person.

## What it does
1. **Console:** four sample breweries (Copper Gully Brewing, Lantern Hill Ales, Owl and Anvil Brewhouse, Tall Pine Beer Works), each with its TTB period, state (open, exceptions, ready to close, approved for filing, filed), drafts waiting, and estimated excise at $3.50 a barrel. The total across clients is at the foot.
2. **Agent inbox (Copper Gully):** Reconciler (3 pours on Tap 6 rung on the old Pilsner button), Capture (malt invoice PDF made into a receipt, 2 lines marked), Close (TTB draft with losses at 2.1 times the six-period average, explained by a logged tank dump). Each slip shows the source files, an expandable "Rows used" table with the rows that matter marked, the proposed change, and Approve, Edit, Reject.
   - Approve slides the slip out and adds it to "Done this period" as "Approved by you, today, h:mm".
   - Edit swaps the values for inputs, checks the range, and the draft is tagged "Edited by you". Editing taxable removals on the Close draft changes the excise once approved.
   - Reject moves it to the done list as returned to the agent.
   - Clearing the last draft flips the period to ready to close: the stamp lands, the console row's pill pops and flashes, and the TTB draft shows as attached.
3. **Owner email preview:** "March is ready to close. 2 exceptions, both explained. Estimated excise $1,443.50. Approve?" with the two explanations listed. Approve marks the period approved for filing (copper stamp, done list entry, confirmation that a person files and pays in Pay.gov). "Mark as filed in Pay.gov" then moves it to filed.
- Lantern Hill has one Capture draft, so it can be flipped too. Works down to 390 px wide.

## What I skipped
- Any marketing copy: the console needs none, so nothing from `landing.md` appears.
- Real email sending, sign-in, the Pay.gov step itself, undo of an approval (it's mentioned, not built), the owner's own view, bookkeeper billing and everything in `later.md`.
- The TTB form layout itself: the draft is shown as an attachment chip, not a rendered 5130.9. Loss lines are named in plain words, not by form line number.
- The design-taste-frontend gate scripts: they're built for marketing pages (hero, sections per screen, photographs), which don't fit an app console. I followed interface-design for the build and the copy-tells list for the words.

## What's next
- Show it to two or three outside bookkeepers: does the inbox match how they close a month, and would they bring a client to it?
- Render the TTB draft with each line opening its entries, which is the core promise in `offer.md`.
- Decide what an owner sees when they tap Approve in the real email, and whether owners want the email at all or prefer the bookkeeper to approve for them.
- Check the excise rounding and the loss/destroyed treatment with the TTB consultant before any real figures go in.

## Smoke test
`/tmp/smoke/smoke-dreamy.js` (Playwright, Chromium, file:// URL, 1440x900 at deviceScaleFactor 1, plus 390x844): **PASS**.
Checked: the page loads; 4 breweries; Copper Gully starts with exceptions and 3 drafts; the rule is shown; the rows table expands; an inline edit saves; approving all 3 drafts flips the header and the console row to ready to close, shows the stamp and "Approved by you" in the done list; the email preview opens with the exact text; the owner's Approve marks it approved for filing with the Pay.gov note; no em dashes; no sideways scroll at 390; no network requests; no console errors or page errors. I looked at the screenshots (start, rows open, ready, email, mobile) and fixed what looked off: table alignment, the chart label overlapping a bar, time format, a sticky sidebar, and the action hints wrapping on phones.
