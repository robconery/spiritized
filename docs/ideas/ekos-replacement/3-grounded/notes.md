# Notes: Grounded prototype, distilleries (Proof report)

File: `prototype/index.html`. One page with all CSS and JS inline. It uses system fonts, makes no network requests and opens from disk. It navigates by plain hash names: `#home`, `#proof`, `#checkout`. The three report tabs switch inside the page. The brewery version stays in `breweries/`.

## How I read the brief
- The product is one deliverable: the distillery's last filed month of TTB reports (5110.40 production, 5110.11 storage, 5110.28 processing) rebuilt from Ekos exports. So the Proof report is both the hero picture on the landing page and the core screen.
- Look: I kept the brewery version's paper-form look. Cream paper, form-blue ink for actions, green for a match, and whiskey amber only for a difference. Serif headings, mono for every proof-gallon figure.
- Signature: the three account cards are the report tabs. Transfers run between them: production to storage, production to processing, storage to processing, and processing out to taxpaid removals. Each transfer is a chip showing sent and received. On the filed reports, storage to processing is amber: "Sent 2,268.4, Received 2,146.0, Missing 122.4". Clicking a chip opens the receiving line.
- Sample data: "Sample Distilling Co.", November 2026, 43 lines (13 production, 15 storage, 15 processing in two parts, bulk and bottled). All figures are in tenths of a proof gallon. Every entry is computed as wine gallons x proof / 100, and the panel shows the wg and proof. Every rebuilt line is the sum of its counted entries. Each closing balance is whatever its account leaves, so every account balances on the rebuild.
- The two differences tell one story. Barrels 1742 and 1743 (122.4 PG) were dumped on Nov 21 and left storage (Storage line 7, which matches). Their receipt into processing was never posted, so Processing line 3 was filed 122.4 short. At the month-end count, the missing spirits showed up as a manual "bulk gain" adjustment, filed on Processing line 5. So the filed processing report balanced and was still wrong in two places. Header: "41 of 43 lines match, 2 explained".
- Delight: Storage line 13, losses on regauge (the angel's share), opens 20 barrel regauges. Barrel 1288 at rack C-4 is flagged in form blue, not amber, because it is "worth a look" and not a filing difference. It lost 8.6 PG, twice the 4.3 PG average for the other 2-year barrels regauged that month; the average is computed from the data. Storage opens first, and the empty panel offers this line as a starting point (the brief's first user action).
- Landing copy is word for word from `landing.md`: hero, Person, Problem with its sources line, Pain, Solution with all nine items, Ask with the four founding plans each marked "(to decide)", the Proof Guarantee, "Founding seats: 10 (to decide).", and the FAQ. Two layout splits keep the exact words: Problem and Pain each set their first sentence as the heading and the rest as body text. The Problem visual only re-uses words from the copy: four places the data lives, the four reports.
- Checkout steps: pick a proof-gallon tier, then a payment step clearly marked as a prototype (nothing charged), then the upload step. Upload takes Ekos exports and filed reports as multi-file inputs and lists the chosen files; send unlocks once there is one of each. The confirmation reads "Files received. Your Proof report arrives within 7 days." with the file list and a dated timeline up to the 14-day guarantee.

## What I skipped
- Story and Struggle (left out per landing.md), testimonials, any customer or proof claim.
- The brewery version's free checker tab: the distillery brief has three features, and the checker is a later marketing item in `offer.md`.
- The design skill's photographs, dealt palettes, scripts and finish gate. They need network access or a full site build, and this is a throwaway prototype. I kept the rules that matter here: the real product UI as the hero visual, one action colour, hover and press feedback, a hero entrance, reduced motion, and 44px targets.
- The excise return (5000.24), Hawaii state reporting, real parsing, real Stripe, real sharing. "Share with bookkeeper" only shows a `.example` link.

## What's next
- Show it to the friend: do the line names and the three-account strip read like their own reports? Ask which Ekos exports they can actually pull.
- Map one real month of the friend's Ekos exports to the three reports by hand before building any parser. The line mapping is the risky part.
- Decide tier boundaries and prices, the seat count and the product name, then swap them in.

## Smoke test (Playwright, Chromium, script at /tmp/smoke-g2/smoke-g2.js)
- Loads from `file://`. Title and hero h1 are present. No console errors or warnings, no page errors, no external requests.
- Proof: 43 lines, 41 match, 2 amber (Processing 3: filed 1,689.5, rebuilt 1,811.9; Processing 5: filed 122.4, rebuilt 0.0). In all three tabs, clicking each of the 43 lines opened the panel on that line, and the panel's sum equalled the rebuilt figure every time. No negative entries or balances.
- The regauge flag text renders, and the amber transfer chip opens Processing line 3.
- Checkout: tier, prototype payment, upload with 2 exports and 1 report listed, then the confirmation with "arrives within 7 days".
- At 390px there is no sideways scroll on any view, and the panel opens as a drawer.
- Screenshots at 1440, 1024 and 390 (scale factor 1), looked at. Fixed along the way: the panel slid under the nav when scrolled to the bottom of a report; account pills overflowed at 390px; source rows were cut off by ellipsis; plan prices were misaligned; the hero excerpt's Match column was clipped on phones.
