# Notes: prototype 2, Confident

File: `prototype/index.html`. One page, inline CSS and JS, system fonts, no network. Open it straight from disk.

## How I read the brief
- The point of this direction is proof: the floor, the stock and the TTB form agree because they all come from one append-only ledger. So the prototype has no stored totals. Every tank volume, every form line and every checklist state is summed from one event list, each time it renders.
- Two halves of one product, side by side: the floor app in a phone frame (dark, big targets, for a wet phone in a cellar) and the desk (the November close on light "ledger paper"). A dashed "ledger sync" wire between them shows live, offline with a count, or sending. On narrow screens they stack.
- The moment of delight is built in. Go offline, log a reading or a transfer, watch the outbox count go up, go back online, and each entry flies across to the desk feed. The form lines it touches flash and show a `+0.45` style change for a few seconds.
- Sample Brewing Co., 8 tanks (6 fermenters, 2 brites), seeded with a month of events: opening balances, 3 brews, a transfer, a packaging run, samples, losses, a keg return and destruction, distributor pickups, 3 Square batches, the month-end count and about 25 readings. Line 11 (cellar on hand) equals the sum of the tanks, and the desk says so.

## What's in it
- **Floor, Today:** due tasks (brew day, package tank 7, gravity checks) and the 8 tanks: tank glyph filled to its level, batch, style, stage tape, latest gravity, temp and volume.
- **Floor, tank detail:** gravity curve from the readings, then a line you type or speak. "tank 4, gravity 1.012, 68 degrees" is parsed in JS into tank, gravity and temp chips, and the log button names the tank. The mic button pretends to listen and types the line in. Readings show in the desk feed but do not change the form.
- **Floor, transfer:** pick source, pick a clean destination, set the volume with +/- buttons, choose whether the source is empty after. The beer left behind posts as a racking loss (line 10), and the move posts to line 19.
- **Floor, package tank 7:** half-barrel kegs and can cases, with the leftover as a packaging loss. It changes lines 6, 7, 10, 11, 13 and 18.
- **Floor, brew day:** Porch Light Pale Ale, 10 steps with target values, one tap each, in order. Lot steps deduct a lot (Citra lot 22-118, 11 lb) and show what is on hand before and after. Knock-out posts 15.20 bbl to line 2 and fills tank 3.
- **Offline toggle** in the app bar: entries queue in the outbox with a badge count and a yellow banner, and sync with the flying-chip animation when you switch back.
- **Undo** on every floor entry (Entries tab, tank detail, brew steps, and the toast). Undo posts a reversal event. Nothing is deleted: the original is struck through and tagged "reversed by #". Undoing a transfer or a packaging run reverses the whole group, including its loss.
- **Desk:** the checklist (counts posted, exceptions cleared, POS reconciled, conservation for every vessel), each with a one-click fix where it makes sense: post the tank 6 dip difference as a loss, accept the Citra count, match the waiting Square batch. When all four pass, "Close November" locks the period, and later floor entries are tagged December. The draft has 19 lines in barrels. Every line opens a panel listing its events (date, event, batch and tank, barrels, recorded by and on which device). Computed lines show their formula with links to the lines behind them. The vessel check shows ledger against dip for each tank.
- The only marketing copy is the one-sentence rule from `landing.md` in the top bar. There are no testimonials or customer names. The product is "[Product]".

## What I skipped or changed
- **Line numbers are my own, in the style of 5130.9.** They do not follow the real form. Because a tank-to-tank transfer nets to zero on the real form, the transfer shows up as line 19 (a memo line) plus its racking loss on line 10. It is not on line 14 as the brief's delight moment says. Before any real use, a TTB consultant needs to map the real 5130.9 lines (the open question in `landing.md`).
- No QR scanning. Tanks are picked by tapping. A "scan" button would just choose a tank anyway.
- Voice is simulated. It always "hears" a sensible line for the open tank.
- No inventory screen, keg tracking, QuickBooks or bookkeeper seat view. Lots appear only inside brew day and the exceptions.
- Times on the floor are simulated (Nov 30, starting around 07:00). Nothing is saved. "Reset sample data" starts over.
- Edge cases are loose: an undo of an entry that later entries depend on (such as undoing a transfer after packaging from the destination) is not blocked.

## What's next
- Show it to one Ekos brewer and one outside bookkeeper. Ask whether the line panel is what they would check before signing, and whether the floor would get used with gloves on.
- Map the real 5130.9 lines and the state report for one founder's state.
- Decide what undo means after a period closes (reverse into December, or reopen the period with a reason).
- Add a bookkeeper view across several breweries, and a printable draft.

## Smoke test
`/tmp/smoke-confident.js` (Playwright, Chromium, 1440x1000 and 390x844, deviceScaleFactor 1). **Pass: 26 checks, no console errors, no page errors, no network requests.**
It checked: 8 tanks and 19 form lines render, and line 11 starts at 204.88. The parser reads "tank 4, gravity 1.012, 68 degrees". A typed reading reaches the desk feed without changing the form, and the mic fills the line. Offline, a transfer from tank 6 to 8 queues 2 entries, the badge shows 2 and the desk stays the same. Back online, line 19 goes to 56.20 and line 10 to 2.47. Packaging tank 7 updates line 13. Undoing the transfer posts reversals (line 19 back to 27.80, line 10 to 2.40) and the feed shows a reversed tag. The line 10 panel opens with its events. Ten brew day taps add 15.20 to line 2. The three desk fixes enable Close, and the period closes. At 390 wide there is no sideways scroll.
I looked at the screenshots and fixed what was off: stage tape stretching full width, the Undo button covering brew step titles, done steps looking disabled, feed items picking up the desk panel's styles because of a class name clash, the footer wrapping badly, the drawer being too narrow, and sideways scroll on a phone.
