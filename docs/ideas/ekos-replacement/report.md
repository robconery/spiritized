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
`expand.md`, `directions.md`. Written for breweries before Rob's update:
1. Dreamy: the back office that runs itself, through bookkeepers. `1-dreamy/brief.md`
2. Confident: the full Ekos replacement, proof first. `2-confident/brief.md`
3. Grounded: TTB Proof only. `3-grounded/brief.md`

Rob's choice is the Confident direction, the whole product, aimed at distilleries.

## Prototypes
Built for breweries before the re-aim. They still show the core ideas (traced TTB lines, the offline floor app, agent drafts) and are throwaway sketches.
- `1-dreamy/prototype/index.html`: bookkeeper console and agent inbox.
- `2-confident/prototype/index.html`: offline floor app beside the period close, every TTB line opening its events.
- `3-grounded/prototype/index.html`: landing page, free checker, reproduced TTB form with two explained differences, mock founding checkout.

Open them with `open docs/ideas/ekos-replacement/*/prototype/index.html`. All three passed a smoke test (loads, core action works, no console errors).

## Notes on the run
- The PDF answered every idea question, so the interview only covered the operator profile, which was assumed.
- The council's main finding was about money timing, not the idea.
- Rob's re-aim came mid-run, so the prototypes, briefs and `offer-breweries.md` / `landing-breweries.md` are brewery versions, kept for the second segment.
- Unverified and important: what data the friend's current system can export, machine-readable TTB gauging tables, and which TTB consultant reviews the spirits mapping.
