# Pipeline run: Ekos replacement (craft distilleries first)

Run Dec 16, 2026, from Rob's "Ekos Replacement: Teardown and Build Spec" (Dec 5, 2026).

## Verdict
**Killed as written, pivoted, then re-aimed by Rob.**
- The plan in the PDF died on one kill criterion: no first dollar within 30 days, because design partners paid nothing until mid-2027 (`obituary.md`).
- The rescue council's survivor: charge founding members from the first month and lead with reproducing the last filed TTB form as proof (`rescue.md`, pivot 5).
- Rob then set the direction: build the whole product with no phase gates, and start with craft distilleries, beginning with his friend's distillery. Breweries come second.
- Current verdict (`verdict.md`): passes all eight criteria, with three conditions: the friend pays (or the second distillery does), the friend runs on each sprint as it lands, and breweries follow so the $1M math works.

## Offer and positioning (decisions open for Rob)
- `offer.md`: **Founding Distillery membership.** The whole product, last filed reports reproduced before cutover, migration done with them, price locked three years, free bookkeeper seat, barrel labels on day one, data forever. **Proof Guarantee:** full refund if the last filed reports can't be reproduced with every difference explained within 14 days.
- Monetization: one subscription per producer, four tiers by annual proof gallons, every feature in every tier, no add-ons, no setup fee, payments at cost. Founders pay half their tier from month one.
- `landing.md`: headline "Close your distillery's month in an afternoon, with TTB reports you can trace line by line and no more spreadsheet compiling."
- **For Rob to decide:** whether the friend pays; prices (proposed $149 to $799 a month across four tiers, half for founders); the guarantee; 10 founding seats; when the founding price ends; the product name.

## Profile it ran on
`../profile.md`. Operator answers were assumed and sent to Rob: developer audience plus one distiller friend, 15 to 20 hours a week with agents, no cold calls, no fundraising, no early hiring, $1M a year goal.

## Research
`research.md`: Ekos, competitors and prices, complaints, the brewery market, plus a distillery addendum: 2,131 craft distillers (down 6.6%), four monthly DSP reports, gauging, distillery software from $49.99 tools to $20,000 to $50,000+ a year ERPs. Most of the base research is from the PDF; the Dec 16 additions are marked. Key new facts: Ekos plans its own MCP server in 2027, and tasting rooms are now 26% of craft spirits sales.

## Voices and votes
- Triage (`obituary.md`): Buyer, Skeptic and Operator all killed the original on criterion 3.
- Rescue (`rescue.md`): five pivots; bookkeeper-only, Exit Kit, course and API licensing died; TTB Proof as founding membership survived. The losers became parts of the winner (channel, onboarding step, marketing).
- Re-vote after Rob's update: in `verdict.md`.

## Directions and briefs
`expand.md`, `directions.md`. Rewritten for distilleries on Dec 16 (brewery versions kept in each direction's `breweries/` folder):
1. Dreamy: the distillery back office that runs itself; agents draft, the owner approves. `1-dreamy/brief.md`
2. Confident: the whole distillery on one ledger. `2-confident/brief.md` (Rob's choice, D-001)
3. Grounded: Proof Before You Switch, the last filed month rebuilt from Ekos exports. `3-grounded/brief.md`

## Prototypes (distilleries)
Each passed a smoke test (loads, core action works, no console errors, no sideways scroll on a phone). They are also private claude.ai pages Rob can click through.
- Dreamy, `1-dreamy/prototype/index.html`: agent inbox for Sample Distilling Co., approve all drafts and the month flips to ready to close; owner approval email; bookkeeper view. https://claude.ai/artifact/TbcMUdzdEkzwC38wZ84nEb
- Confident, `2-confident/prototype/index.html`: offline floor app (still run with cuts, barrel fill, regauge, dump) beside the desk close with the three reports, every line opening its events. https://claude.ai/artifact/TptpoANJwco75Vnh1DLdvB
- Grounded, `3-grounded/prototype/index.html`: landing page, Proof report of 43 lines across 5110.40, .11, .28 with two explained differences, mock founding checkout. https://claude.ai/artifact/1eSE9NbotsJtHhe5Zu621j

Open locally with `open docs/ideas/ekos-replacement/*/prototype/index.html`. Brewery versions: `*/breweries/prototype/index.html`.

## Notes on the run
- The PDF answered every idea question, so the interview only covered the operator profile, which was assumed.
- The council's main finding was about money timing, not the idea.
- Rob's re-aim came mid-run. The briefs and prototypes were rebuilt for distilleries; the brewery versions and `offer-breweries.md` / `landing-breweries.md` are kept for the second segment.
- Unverified and important: what data the friend's current system can export, machine-readable TTB gauging tables, and which TTB consultant reviews the spirits mapping.
