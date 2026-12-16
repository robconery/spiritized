# Decisions

Append-only. Newest at the bottom.

## D-001 · 2026-12-16 · spec
**Status:** accepted
**Decision:** Build the whole product (the pipeline's Confident direction), with no phase gates, for US craft distilleries first, starting with Rob's friend's distillery. Breweries are the second segment on the same ledger.
**Why:** Rob's direction on Dec 16: "I want to tackle the whole thing. There are no phases here... go with distilleries straight away." The friend is a warm first customer and their distiller friends are the next ones.
**Alternatives:** Breweries on Ekos first with gated phases, as in the teardown PDF (set aside by Rob); TTB Proof alone first (the Grounded direction).
**Touches:** docs/spec.md, docs/plan.md, docs/ideas/ekos-replacement/report.md

## D-002 · 2026-12-16 · spec
**Status:** proposed (prices, seats and the friend's terms wait for Rob)
**Decision:** One subscription per organization, every feature in every plan, unlimited users, priced by annual proof gallons in four tiers. Founding distilleries pay half their tier from the first month, locked three years, with the Proof Guarantee. No add-ons, no setup fee, payments at Stripe cost.
**Why:** The pipeline killed "free until phase 2" on first dollar (obituary.md). Gated plans and add-ons are a top Ekos complaint.
**Alternatives:** Free design partners (no revenue for months); feature tiers (the complaint we answer).
**Touches:** src/billing/plans.ts, docs/ideas/ekos-replacement/offer.md

## D-003 · 2026-12-16 · spec
**Status:** accepted
**Decision:** The home page uses `docs/ideas/ekos-replacement/landing.md` (distillery version). Story and Struggle stay out until Rob provides the friend's story with permission. Product name is a placeholder.
**Why:** The pipeline invents no story or proof.
**Touches:** src/app/page.tsx

## D-004 · 2026-12-16 · architecture
**Status:** accepted, to revisit in sprint 2
**Decision:** Start the ledger on D1 with Drizzle, behind core ports (event append, projections), as the starter kit does. Revisit a SQLite Durable Object per organization (the PDF's design) if single-writer ordering or point-in-time restore needs it.
**Why:** The kit's architecture check, adapters and tests already target D1. Ports keep the swap contained. The PDF itself says to check Durable Object limits and restore before committing.
**Alternatives:** Durable Object per organization from day one (more infrastructure before the first screen).
**Touches:** src/core/ledger, src/adapters/d1, src/db/schema.ts

## D-005 · 2026-12-16 · process
**Status:** accepted
**Decision:** No customer files from a drafted TTB report until a compliance consultant who knows distilled spirits plants has reviewed the form line mapping and the golden tests.
**Why:** A wrong number is the customer's liability and ends trust.
**Touches:** docs/plan.md sprint 7

## D-006 · 2026-12-16 · feature
**Status:** accepted
**Decision:** Product-design pass on the new spec added three delights: a "turning 2 this month" barrel list, a copy button per field in Pay.gov order on the filing packet, and a countdown to the 15th with what's left to close. The sample distillery, the yield-and-cost screen after bottling, and QR labels at setup were already in the spec from the PDF.
**Why:** Each removes friction at a moment distillers care about (age statements, filing day, the due date).
**Touches:** docs/spec.md F6 and F8, docs/plan.md P-044, P-066, P-067
