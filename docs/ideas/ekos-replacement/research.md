# Research: Ekos replacement

Two sources. Most of this comes from Rob's teardown PDF (pages read Dec 5, 2026; its source list is on pages 31 and 32). A check on Dec 16, 2026 added the items marked **New**. Claims the PDF itself marked unverified stay marked.

## History of the idea
- Ekos: founded 2014, Charlotte NC. About $29M raised, Series B Dec 2021. Bought by Next Glass Oct 27, 2025. 1,400+ producers by Nov 2026.
- Next Glass also owns Ollie (about 600 producers, the "affordable option"), Untappd, Untappd for Business (about 15,000 venues), Oznr, PaySmart, OrderHub. Stated plan: combine Ollie's interface with Ekos's reporting and compliance; merge Ollie Order and Ekos Order Hub. No merge timeline.
- Price freeze: existing Ekos customers keep their price for two renewals from Oct 2025. First renewals outside the freeze arrive from about late 2027.
- Newer entrants: BrewLedger ($49.99 flat) already claims an event ledger, an offline mobile app and an autofilled 5130.9 for small breweries. Beer30 and Breww shipped AI features in Oct 2026.
- No dead products found in this pass. Not researched: why earlier brewery ERPs stalled.

## Competitors and prices

| Vendor | Price | Notes |
| --- | --- | --- |
| Ekos | Quote only. Reported $325 to $599 a month per location (RaftLabs 2026); one brewery's renewal went from $2,148 a year to $8,700 a year in 2022, annual only (ProBrewer) | TTB reports, accounting sync, keg tracking gated above the entry plan. POS sync is a paid add-on, end-of-day batches. No public API. |
| Ollie | $201 Ops, $366 Standard a month, 3-year lock | Flat at any volume. QuickBooks Online. |
| Beer30 | $30 Lite to $313 a month | Free AI "Insights" since Oct 14, 2026. |
| Breww | From £29.99 a month | Connects to ChatGPT and Claude since Oct 1, 2026. 500+ breweries. |
| Brew Ninja | $289 / $435 / $849+ a month, annual | Add-ons: QuickBooks $50, kegs $75, lots $20. |
| BrewLedger | $49.99 a month flat | Read-only ledger, offline app, autofilled 5130.9. Small breweries. |
| Ohanafy | Quote | Salesforce-based, $10.7M raised. Larger breweries. |
| InnoVint, vintrace | Quote; vintrace from $95 | Wine. |

**New:** Next Glass plans to add an MCP server to Ekos "beginning next year" (2027), so customers can query Ekos data from ChatGPT and Claude. Source: Craft Beer & Brewing, "2027 tech trends in brewing part I", Aug 20, 2026, a sponsored article by Next Glass. https://www.beerandbrewing.com/2027-tech-trends-in-brewing-part-i-building-the-intelligent-brewery

## What buyers pay for today
- Ekos: reported $4,000 to $9,000 a year for the target customer (PDF p. 9).
- Onboarding is a service: a specialist and about six guided hours.
- Outside bookkeepers and fractional CFOs that serve craft breweries exist and market on exactly this pain. Kept (kept.pro) names Ekos, QuickBooks and Square, and quotes a client on "numerous errors stemming from third-party integrations to our accounting system". **New.** https://kept.pro/accounting-for-craft-breweries
- CraftKeeping and similar firms specialize in craft beverage books. **New.** https://accountants.ramp.com/listings/craftkeeping
- TTB publishes a free 5130.9 worksheet PDF and a sample report, so the bare arithmetic is free. **New.** https://www.ttb.gov/images/pdfs/51309worksheet.pdf

## Complaints, in buyers' words (Capterra unless noted, PDF pp. 5 to 6)
- "very sluggish" interface (a CEO, Sept 2023); slow saves, stalled syncs.
- No autosave: sales staff scroll to the top of a long form to save (Aug 2023).
- Wrong batch tasks "cannot be deleted without a help desk request" (Aug 2023).
- Mobile app "buggy" and slower than the web (Sept 2023), worse with each iOS release (Nov 2020).
- Reports hard to customize, too many to find the right one, custom reports time out.
- "unwarranted" price increases (a co-founder, Aug 2023).
- Chose Ekos for the Arryved integration, which then cost extra (Sept 2023).
- A winery lost functions at harvest and went back to paper (Sept 2023).
- QuickBooks item mapping "sometimes faulty"; weekend bookkeepers had no support.
- Users want raw data for pivot tables; the answer is a separate data warehouse product.
- Layout "overwhelming" for beginners.
- Ratings: 4.3 of 5 on Capterra (57 reviews), 4.1 of 5 on G2 (38).

## What users like and a replacement must match
QuickBooks sync (most praised; one brewery left for Ollie and came back for it). Facility View drag-and-drop planning. Order Hub. Unlimited users. One system from raw materials to invoice. Responsive support.

## Market
- 9,344 US breweries in June 2026, down 1.8% in a year. 481 closed and 300 opened in 2025. Craft volume down 4% in H1 2026 (Brewers Association midyear, also cited in the Aug 2026 article above).
- 2,131 craft distillers in Aug 2026, down 6.6% (ACSA).
- Next Glass holds about 2,000 producers across Ekos and Ollie.

## Open wedges (PDF p. 9, updated)
| Claim | Status |
| --- | --- |
| Cheaper than Ekos | Taken |
| Public flat pricing | Taken (Ollie, BrewLedger) |
| Ask your data with AI | Taken (Beer30, Breww); Ekos MCP planned 2027 (**New**) |
| Offline floor app | Claimed only by BrewLedger, at the small end |
| Move off Ekos in a weekend, last filed TTB form reproduced as proof | Open |
| Every TTB number traceable to its entries | Open at the mid-size tier |
| Agents that do back-office work and wait for approval | Open |
| POS sales posted within minutes, self-serve | Open against Ekos |

## Unverified (from the PDF and this pass)
- Whether Ekos exports transactions at the detail needed to replay a TTB period. Not found in any public help page in this pass. The whole migration proof depends on it.
- Durable Object storage limits and point-in-time recovery.
- App review steps at Intuit, Xero, Toast, Arryved.
- The season when breweries change systems.

---

# Addendum, Dec 16, 2026: re-aimed at craft distilleries

Rob's update: build the whole product, no phase gates, and start with craft distilleries, beginning with a friend's distillery. Breweries come later.

## Market
- 2,131 active craft distillers through Aug 2026, down 6.6% in a year; 2025 was the first year closures outpaced openings. Craft = up to 750,000 proof gallons a year. Source: ACSA data via Whisky Advocate, https://whiskyadvocate.com/american-craft-spirits-data-2026
- Craft spirits sales fell 3.7% to $7.3B in 2025 (third straight decline); volume down 8% to 11.7M 9-liter cases. Same source.
- Tasting rooms are now 26% of craft distillery sales, up from 14% in 2015. Only 11 states allow direct shipping of spirits. Same source.
- For $1M a year at $300 a month (280 customers), distilleries alone means about 13% of craft distillers, against about 3% of breweries. Breweries stay in the plan as the second segment.

## TTB requirements for a distilled spirits plant (DSP)
- Monthly operations reports, due the 15th of the following month: TTB F 5110.40 Production, 5110.11 Storage, 5110.28 Processing (and 5110.43 denaturing, industrial only). Paper or Pay.gov. Source: 27 CFR 19.632, https://www.law.cornell.edu/cfr/text/27/19.632 ; TTB due dates page, https://www.ttb.gov/taxes/tax-audit/due-dates-for-operational-reports
- TTB's due-dates page lists DSP reports as monthly only; quarterly options there apply to beer and wine.
- Excise return TTB F 5000.24; filing frequency by liability. (Quarterly eligibility for small DSPs: unverified.)
- Spirits tax: $2.70 a proof gallon on the first 100,000 proof gallons (PDF p. 18, TTB tax rates). Higher brackets not checked in this pass.
- Proof gallons need gauging: wine gallons, proof, temperature correction from the TTB Gauging Manual tables (27 CFR part 30). The tables must be loaded as data. (Not yet sourced in machine-readable form.)

## Distillery software and prices
| Vendor | Price | Notes |
| --- | --- | --- |
| Ekos | Quote | Added spirits in Oct 2024. Reviewers summarized by Capterra say distilleries find the workflow less natural (PDF p. 6). No general ledger, no tasting-room POS (AnyRoad). |
| Whiskey Systems | Not published; month-to-month or yearly | US craft distilleries; strong TTB feature set, barrel tracking, QuickBooks export, timeclock, tour bookings. Does not tie production costs to financials (AnyRoad). |
| Crafted ERP | About $20,000 to $50,000+ a year before implementation; months to deploy | NetSuite-based. Breckenridge Distillery moved from Whiskey Systems plus QuickBooks to it (AnyRoad). |
| Ollie for distilleries | $201 / $366 a month (Ollie's published plans) | Launched Sept 2026 (PDF p. 4). |
| DISTILL x 5, Proof 8, Masterdistiller, Unleashed | Quote | Barrel and cask tracking, TTB reporting; DISTILL x 5 leans on guided onboarding. |
| StillTrack | $49.99 a month | Small distilleries; spirits register, barrel tracking. No sales or distribution. Vendor blog, Aug 2026. |
| Spreadsheets | Free | "Most distilleries outgrow them within one to two years" (AnyRoad, StillTrack, both vendors). Warning signs: monthly TTB compiled by hand, month-end pulling from three or more systems, counts not matching books. |

Sources: AnyRoad, https://blog.anyroad.com/post/distillery-operations-management-software ; StillTrack, https://www.stilltrack.app/blog/best-distillery-management-software/ ; Guideflow, https://www.guideflow.com/blog/distillery-software . All three are vendor blogs.

## What changes for the wedges
- "Reproduce your last filed TTB reports before you switch" is still open, and harder for spirits (four reports and gauging), which makes it more valuable.
- "Every TTB number traceable to its entries" is still open; the spirits forms have three accounts that must agree with each other, where errors hide.
- Offline floor app: no distillery vendor found that claims it.
- The first customer is Rob's friend, so reach (kill criterion 2) now rests on a warm introduction and their distiller friends.
