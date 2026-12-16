# Notes: Grounded prototype (TTB Proof)

File: `prototype/index.html`. One page, inline CSS and JS, system fonts, no network requests. Opens from disk. Hash routes: `#home`, `#checker`, `#proof`, `#checkout`.

## How I read the brief
- The product is one report: the filed 5130.9 rebuilt from Ekos exports. So the Proof report is the hero picture on the landing page (a live excerpt of Part 2 with the two amber lines and the double-entered rows) and the core screen.
- Look: a paper form on a desk. Cream paper, form-blue ink for actions, cellar green for a match, amber only for a difference (amber means "look here" and nothing else). Serif for headings, mono for every barrel figure, so it reads like a ledger, not a SaaS dashboard.
- Sample data: "Sample Brewing Co.", November 2026, 33 lines in three parts (bulk beer, kegs, bottles and cans). Every rebuilt line adds up exactly from its entries (the smoke test checks all 33). Each part balances.
- The two differences tell one small story: a keg return entered twice on Nov 14 (rows 412 and 413, line 14, +0.50), and a 0.50 bbl "kegs lost" adjustment on Nov 30 that has no event behind it and offsets it (line 21). So the filed form balanced while being wrong in two places. That is the case for proof over a balance check.
- Checker: three part cards with the brief's formula, live as you type. The seeded sample has Part 2's closing at 166.50 (should be 164.50), so it shows "2 of 3 parts balance. Part 2 breaks by 2.00 bbl." with a plain hint that names the closing figure that would fix it.
- Checkout: tier, prototype payment (marked, nothing charged), upload (file inputs list the chosen files; send is enabled once an export and the form are chosen), confirmation with "arrives within 7 days" and a dated timeline up to the 14-day guarantee.
- Landing copy is word for word from `landing.md`: hero, Person, Problem (with its sources line), Pain, Solution, Ask with the four plans, the guarantee, seat limit and FAQ. Section labels are the outline's own words. Prices carry "(to decide)". Product name stays "[Product]", with "name TBD" in the logo slot.

## What I skipped
- Story and Struggle (left out per the brief), the "no proof quotes" build note, testimonials.
- Photographs and the design skill's dealt layouts, palette scripts and finish gate: they need network access or a full page build, and this is a throwaway prototype. I kept the skill rules that matter here: the real product UI as the hero visual, plain copy, one action colour, hover and press feedback, hero entrance, reduced motion.
- Real sharing (the "Share with bookkeeper" button shows a fake `.example` link), real Stripe, real file parsing.

## What's next
- Show the report to two or three Ekos owners and a bookkeeper. Watch whether they click a matched line (the brief's moment of delight) or only the amber ones.
- Decide prices, seat count and the product name, then swap them in.
- Map one real brewery's Ekos exports by hand to check the line mapping holds before building any parser.

## Smoke test (Playwright, Chromium, script at /tmp/smoke3/smoke-grounded.js)
- Page loads from `file://`, hero h1 present. No console errors, no page errors, no external requests.
- Proof: 33 lines, 2 amber, header "31 of 33 lines match", "2 explained, 0 open". Clicking line 14 opens the panel with its cause and 10 entries (9 counted, sum 4.50). Every line's entries sum to its rebuilt figure.
- Checker: seeded result "2 of 3 parts balance. Part 2 breaks by 2.00 bbl."; after setting closing to 164.50, "All 3 parts balance."
- Checkout: tier, pay, upload (2 files listed, send enabled), confirmation "Files received. Your Proof report arrives within 7 days."
- 390px wide: no sideways scroll, panel opens as a drawer.
- Screenshots at 1440 and 390, scale factor 1, looked at. Fixed along the way: sticky table header covering Part 1's heading, serif font leaking into status pills, plan buttons wrapping, the empty right column on the confirmation step, and missing tabs on phones.
