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

## D-007 · 2026-12-16 · spec
**Status:** accepted
**Decision:** Rob's friend's distillery uses the product free, as a design partner. Paying founders start with the second distillery.
**Why:** Rob's call on Dec 16. In return, ask the friend for Ekos exports, last filed reports, feedback each sprint and introductions to other distillers.
**Touches:** docs/spec.md, docs/ideas/ekos-replacement/offer.md, verdict.md

## D-008 · 2026-12-16 · process
**Status:** accepted
**Decision:** Commits go to `main` (trunk-based, as CLAUDE.md says).
**Why:** Rob said so on Dec 16.

## D-009 · 2026-12-16 · data
**Status:** accepted
**Decision:** Ekos is the first import source for migration and the proof before cutover, because the friend runs on Ekos. Spreadsheet import (barrels) is second.
**Why:** The friend's answer on Dec 16. The Ekos export research from the brewery work applies directly.
**Touches:** docs/spec.md F9, docs/plan.md sprint 8

## D-010 · 2026-12-16 · spec
**Status:** proposed
**Decision:** Pricing stays open. The proposed four tiers ($149 to $799) are a starting point only; Rob finds the top too high for getting started.
**Why:** Rob's Dec 16 answer. Revisit before sprint 1's plans go live to paying founders.
**Touches:** src/billing/plans.ts

## D-011 · 2026-12-17 · scope
**Status:** accepted
**Decision:** Build prototype 3 (Dreamy: agents draft the month, a person approves) as v0.9 in one pass, with prototype 2's floor view (what is in every tank and barrel) and simple printable invoicing added. 1.0 follows full testing.
**Why:** Rob's messages of Dec 17. Grant (distiller) walks the floor; Vindi (back office) closes the month and invoices.
**Touches:** src/app/app/, src/core/

## D-012 · 2026-12-17 · data
**Status:** accepted
**Decision:** Quantities are stored as REAL in US units (wine gallons, proof, proof gallons = wg × proof / 100), rounded to two places for display and reports. Money stays in integer cents.
**Why:** TTB reports are in proof gallons to a tenth; floats at two places are enough and keep the code simple. Revisit with dated gauging tables (P-031 is only the formula today).
**Touches:** src/db/schema.ts, src/core/ledger/model.ts

## D-013 · 2026-12-17 · spec
**Status:** accepted
**Decision:** Report drafts use simplified line numbers and wording for 5110.40, 5110.11, 5110.28 and 5000.24. Every line keeps the ids of the events behind it. A compliance consultant maps them to the current forms before anyone files from them.
**Why:** Getting the month flow in front of Grant and Vindi matters more now than exact form lines; the mapping is a table change later.
**Touches:** src/core/reports/model.ts

## D-014 · 2026-12-17 · architecture
**Status:** accepted
**Decision:** Agents are deterministic rules in core (Reconciler, Capture, Warehouse, Close), not an LLM. They write drafts with the rows they used; nothing posts until a person approves. They run after every write.
**Why:** Repeatable, testable and free to run. An LLM can explain drafts later without deciding them.
**Touches:** src/core/agents/

## D-015 · 2026-12-17 · data
**Status:** accepted
**Decision:** Multi-tenant by company (org) with unlimited facilities per company and three roles: Owner, Back office (log, approve, close, invoice), Floor (log). One person can belong to several companies (a bookkeeper) and switches between them. The active company and facility live in httpOnly cookies, checked against memberships on every request.
**Why:** Rob: single-distillery operations with several sites (Kauaʻi now, maybe Oʻahu), and a back office that is not the distiller.
**Touches:** src/core/tenancy/, src/app/lib/company.ts

## D-016 · 2026-12-17 · feature
**Status:** accepted
**Decision:** Invoicing is simple: customers, draft, issue, mark paid, void, and a print view that saves as a PDF from the browser. Issuing can record the bottles as removed taxpaid; voiding reverses that. No email sending, payments or QuickBooks yet.
**Why:** Rob: "just make it a simple invoicing system for now that she can just print out."
**Touches:** src/core/sales/, src/app/app/invoices/

## D-017 · 2026-12-17 · feature
**Status:** accepted
**Decision:** Sign-in is Google or an emailed code. GitHub sign-in is removed. Stripe and Resend stay stubbed until Rob adds keys (codes print to the dev console; billing shows a setup note).
**Why:** Rob: this is for regular folks, not developers.
**Touches:** src/adapters/auth/auth.ts, src/app/sign-in/, cloudflare.config.ts

## D-018 · 2026-12-17 · spec
**Status:** accepted
**Decision:** Founding plans are four sizes at $75, $150, $250 and $400 a month (half of the proposed regular tiers), locked for three years. Still proposals under D-010.
**Why:** Gives the account page and checkout something real to show; Rob sets final prices.
**Touches:** src/billing/plans.ts

## D-019 · 2026-12-17 · feature
**Status:** accepted
**Decision:** Every new person can open a sample distillery (Sample Distilling Co., Kauaʻi) with seven months of history, six filed months and a November with open drafts, so the month flow can be tried before setup.
**Why:** The app is empty until a distillery is set up; the sample shows the whole loop in a minute.
**Touches:** src/core/sample/

## D-020 · 2026-12-17 · scope
**Status:** accepted
**Decision:** Not in 0.9: offline floor app, Ekos import, Square and QuickBooks, PDF capture, blending screen, price lists, the question box, API. Times show in Hawaiʻi time for everyone until a company time zone setting exists.
**Why:** Time. They are next in the plan.
**Touches:** docs/plan.md, src/components/app/fields.tsx

## D-021 · 2026-12-17 · feature
**Status:** accepted
**Decision:** The app is a full MCP server at `/mcp` (Streamable HTTP, JSON responses) with 39 tools covering what the screens do: reads, floor entries, drafts, month close, invoices and setup. Auth is a per-person, per-company API key sent as a Bearer token, stored as a SHA-256 hash, made and revoked on the Connect page. Tools call the same core commands, so roles and closed months apply unchanged. Hand-written protocol handler instead of the SDK, so it runs on Workers without a Node transport.
**Why:** Rob asked for "a full MCP too" on Dec 17.
**Alternatives:** OAuth 2.1 for claude.ai connectors (later; keys work in Claude Code and Desktop now). The MCP SDK's server (needs a Node HTTP transport).
**Touches:** src/core/access/, src/app/lib/mcp/, src/app/mcp/route.ts, src/app/app/connect/, migrations/0002_api_keys.sql, docs/guides/mcp.md

## D-022 · 2026-12-18 · feature
**Status:** accepted
**Decision:** The MCP server signs people in with OAuth 2.1 so Claude and ChatGPT connect by pasting the address and approving: protected resource metadata, authorization server metadata, dynamic client registration, authorization code with PKCE S256, rotating refresh tokens with reuse detection. The consent screen asks which company. Hand-written in core (`src/core/oauth`) rather than Better Auth's MCP plugin, because the grant must be tied to a company and role, not just a user. API keys stay for scripts.
**Why:** Rob on Dec 18: "I want an oauth/login 'Click here to connect Claude'."
**Alternatives:** Better Auth's MCP/OIDC plugin (user-scoped, no company choice). Client ID Metadata Documents (later, alongside registration).
**Touches:** src/core/oauth/, src/adapters/d1/oauth.ts, src/app/oauth/, src/app/.well-known/, src/app/mcp/route.ts, src/app/app/connect/, migrations/0003_oauth.sql

## D-023 · 2026-12-18 · spec
**Status:** accepted
**Decision:** The product is named Proofline (from names.md; trademark still unchecked). APP_NAME defaults to Proofline; the Worker, D1 database and R2 bucket are named proofline and proofline-files.
**Why:** Rob picked it on Dec 18.
**Touches:** src/adapters/env.ts, cloudflare.config.ts, .dev.vars.example

## D-024 · 2026-12-18 · feature
**Status:** accepted
**Decision:** The public footer has Product, Company and Legal columns, then a band in Big Wave's own colours (green #0E4633, cream #FBEFDC, orange #C9573A, Fraunces) that reads "A Big Wave property · Big Wave Innovations" and links to bigwave.style. Copyright is Big Wave Innovations. The rest of the site keeps Proofline's look.
**Why:** Rob on Dec 18: a nice footer with his bigwave.style branding.
**Touches:** src/components/site/site-footer.tsx, public/brand/bigwave.png, src/app/help/page.tsx

## D-025 · 2026-12-18 · design
**Status:** accepted
**Decision:** A new look across the site and app, "the still house at golden hour". Fraunces (variable, soft axis on) for display and Geist with tabular figures for everything else, both bundled from npm, with no font requests to Google and no monospace for numbers. Palette: limestone ground #f3f1ec, barrel-char ink and dark bands #1b1410, polished copper #b84d1c for the main action, spirit amber #e9a43c used only for liquid and proof gallons. Pill buttons with a glossy copper highlight, 18px cards with layered shadow, soft focus halos. Signature: the `Vessel` gauge (amber liquid with a moving meniscus) on the account strip, floor tiles, barrel rows, pricing tiers and sign-in. Landing, about, help and privacy pages open on a dark char hero; the landing preview floats on an animated spirit line. New mark: a char square with amber spirit and a cream proof line.
**Why:** Rob on Dec 18: the look and feel were "mid" and should feel "lickable".
**Also:** Approve lands an "Approved" stamp on the draft card at once; an empty inbox shows an "All clear" stamp; the 6-digit sign-in code signs in as soon as it is typed or pasted; the "Agents never file" banner moved from the top of the inbox into the agents card. Design system notes in `.interface-design/system.md`.
**Touches:** src/app/globals.css, src/components/app/vessel.tsx, src/components/app/*, src/components/site/*, src/app/page.tsx, src/app/sign-in/, src/app/app/{layout,page,floor,barrels}, public/favicon.svg, package.json

## D-026 · 2026-12-18 · feature
**Status:** accepted · practice mode superseded by D-035
**Decision:** Ask, a chat screen at `/app/ask`, lets people "chat with their distillery". It reuses the MCP server's tools (D-021) so answers come from the ledger and run as the person asking, with their role. Read-only tools run by themselves; any tool that changes something comes back as a card with a Post button, and only the tap posts it (as the person), with Undo after. The model is Claude Opus 5.5 over the Messages API with the official SDK, streamed as newline-delimited JSON from a route handler, effort low (lookups, someone waiting on a phone), server-side refusal fallback on, tools and standing instructions cached. With no `ANTHROPIC_API_KEY` a practice stand-in (Null Object) answers simple questions by keyword and turns readings into cards, through the same loop. History lives in the browser, text only; each question is a fresh model conversation that gets the last 16 lines. Ask sits third in the side nav and in the middle of the phone bar.
**Why:** Rob on Dec 18: "is there a way we could have Grant chat with his distillery?" An MCP connector needs Claude or ChatGPT set up; Ask works the moment someone signs in, on the floor phone.
**Alternatives:** Only the MCP connector (needs an outside assistant). Letting the model post directly (breaks "agents propose, people approve"). Storing conversations in D1 (not needed yet). A server action instead of a route (cannot stream).
**Touches:** src/core/chat/, src/adapters/ai/, src/app/lib/chat/run.ts, src/app/lib/mcp/server.ts (callTool), src/app/lib/mcp/context.ts, src/app/app/ask/, src/app/app/layout.tsx, src/components/app/nav.tsx, cloudflare.config.ts, .dev.vars.example, docs/guides/ask.md

## D-027 · 2026-12-18 · feature
**Status:** accepted
**Decision:** Product-design pass on Ask. Added: starter questions written from the distillery's own tanks and drafts; speech that asks as soon as you stop talking; the conversation kept on the device until New question. Also: a small gauge on each lookup chip fills when the lookup returns; posted cards get the Posted stamp; the greeting uses the person's first name and the Hawaiʻi time of day. Cut: a conversation list, a model picker and any settings; a Send tap after speaking; Invoices from the phone bar (owners get Close, desk roles keep Invoices or Ledger; everything stays in the side nav on a desk).
**Why:** Grant asks from the floor with busy hands; the first screen should already show what it can answer about his tanks.
**Touches:** src/app/app/ask/, src/core/chat/model.ts, src/app/app/layout.tsx


## D-028 · 2026-12-18 · feature
**Status:** accepted
**Decision:** Each company connects its own Claude or ChatGPT account for Ask, on the Connect page (renamed "Connect AI"). An owner (the `setup` permission) pastes an API key; Proofline checks it with the provider (a models list call), seals it with AES-256-GCM under a key derived from `AI_KEY_SECRET` (falls back to `BETTER_AUTH_SECRET`), and stores it in a new `ai_key` table, one row per company and provider. The first key connected becomes the one Ask uses; with both connected, "Use for Ask" switches. Ask picks, in order: the company's key, the app-wide `ANTHROPIC_API_KEY` if set, then practice mode. ChatGPT answers run through OpenAI's Responses API, model `gpt-6.2-sol`, effort low, nothing stored at OpenAI. The page now has two sections: 1 "Built in" (Ask on the company's account) and 2 "Bring your own" (any MCP assistant, such as Claude, ChatGPT, Grok or Muse, on that person's own plan).
**Why:** Rob on Dec 18: the Claude and ChatGPT boxes should set up a key per account, and make clear that MCP is the option for any other AI tool.
**Alternatives:** A sign-in button that gets a key (what Rob asked for). Not possible today: Anthropic offers no OAuth that gives a third-party app an API key, and its Feb 2026 terms bar using Claude subscription sign-ins in other products. OpenAI's "Sign in with ChatGPT" gives hosted websites identity only, through a partner waitlist; using the ChatGPT plan for model calls is a preview for open-source apps on loopback addresses. OpenRouter does have an OAuth (PKCE) flow that returns a key; offered to Rob as an add-on, not built yet. One app-wide key paid by Proofline (rejected: Rob wants each company on its own account).
**Touches:** src/core/ai/, src/adapters/ai/{key-check,openai-chat}.ts, src/adapters/system/secret-box.ts, src/adapters/d1/ai.ts, src/db/schema.ts, migrations/0004_ai_keys.sql, src/wiring.ts, src/app/app/connect/page.tsx, src/app/app/ask/, src/app/app/actions.ts, cloudflare.config.ts, .dev.vars.example, docs/guides/ask.md

## D-029 · 2026-12-18 · design
**Status:** accepted
**Decision:** Rob's equipment illustrations (mash tun, fermenter, still, spirit safe, barrel, bottle, steam boiler) ship as 192px and 640px transparent WebP in `public/illustrations/` (44 MB of PNG down to under 500 KB), drawn by one `StageArt` component that multiplies them into light grounds. Placement follows Design's spec v2 after Steve's review: an 84px picture standing in the liquid on every floor tile and the Rickhouse tile, fermenters at 72px and 80% so the numbers stay loudest (hidden on tiles under 300px wide); a 40px picture in a fixed left column on each Log work row; on the vessel and barrel pages a strip of where it sits in the plant (Ferment, Still, Safe, Barrel, Bottle), its own place at 60px with an ink bar and the others small and grey, plus a hero picture on the vessel page; a full-strength barrel or bottle with the button that fixes it on true first-run empties only ("No barrels yet", "No invoices yet"), never on filter misses; a "Mash to bottle" band on the landing page after the hero, joined by one amber line. No art on home, close or inputs, no animation. The steam boiler stays out of the app (small, it reads as a fourth tank). Missing art for later: a grain sack, a case of bottles, small-size cuts of the three silver tanks.
**Why:** Rob on Dec 18: make the app highly visual, with a picture beside a batch at every stage.
**Alternatives:** A six-stage strip on a batch page (no batch page exists, and only mash, readings and still runs carry a batch id); faded art behind the dark hero (costs headline contrast).
**Touches:** public/illustrations/, src/components/app/stage-art.tsx, src/components/app/floor-ui.tsx, src/components/app/fields.tsx, src/app/app/floor/, src/app/app/barrels/page.tsx, src/app/app/invoices/page.tsx, src/app/page.tsx

## D-030 · 2026-12-18 · design
**Status:** accepted
**Decision:** The Big Wave band at the foot of the site is black (#000) and shows Big Wave's own reversed logo (orange wave, cream type) at 150–160px wide, from the Big Wave agent's brand files, with "A Big Wave property" and Big Wave's tagline "Bringing AI to Hawaii businesses" linking to bigwave.style. Replaces the green band and the round 180px image from D-024. Big Wave's rules: no dark green on black, orange or cream only, logo at least 140px wide.
**Why:** Rob on Dec 18: make the Big Wave footer black, with the logo and icon from Big Wave.
**Touches:** src/components/site/site-footer.tsx, public/brand/

## D-031 · 2026-12-18 · design
**Status:** accepted
**Decision:** Rob's own Proofline artwork replaces the drawn mark: the round glass with copper spirit at its proof line (icon) and the horizontal logo with the spaced "Proofline" wordmark, from his Drive (Shots). Trimmed and resized from 2048–2720px PNGs to small WebP files in `public/brand/` (light ground: navy line and type as drawn; dark ground: navy turned cream #FBEFDC). `Mark` (icon) and `Logo` in `src/components/site/icons.tsx` draw them. The logo leads the site header (46px), footer (54px), sign-in and the desktop app header (40px); the icon alone is the app header on phones, the favicon (64px PNG) and the home-screen icons (180, 192, 512px on limestone). The old favicon.svg is gone.
**Why:** Rob on Dec 18: use his icon and logo files.
**Touches:** public/brand/, public/favicon.png, public/apple-touch-icon.png, public/icon-192.png, public/icon-512.png, src/components/site/icons.tsx, src/components/site/site-header.tsx, src/components/site/site-footer.tsx, src/components/site/product-preview.tsx, src/app/sign-in/page.tsx, src/app/app/layout.tsx, src/app/layout.tsx

## D-032 · 2026-12-18 · billing
**Status:** accepted
**Decision:** Proofline bills through Rob's Big Wave Stripe account (Red4 Aerospace LLC), in live mode. One product, "Proofline" (prod_VpnGIkmVHSw0h5, statement descriptor PROOFLINE), with four monthly USD prices at the D-018 founding amounts: founding-1 $75 (price_1Uo7gE2AbNLy7HIm8Zc1MtAF, lookup key proofline_founding_1), founding-2 $150 (price_1Uo7gE2AbNLy7HIm4kc2C0Ic), founding-3 $250 (price_1Uo7gF2AbNLy7HImP0xcKqgx), founding-4 $400 (price_1Uo7gF2AbNLy7HIme2EXPdkB). The price ids go in STRIPE_PRICE_FOUNDING_1 to 4. The test key Rob has belongs to the SevenFigs account, so there is no Proofline test mode yet. The webhook secret comes when the endpoint is added at deploy.
**Why:** Rob on Dec 18: set the pricing up in Stripe under the name Proofline, in the Big Wave account.
**Alternatives:** Test prices in the SevenFigs test account (wrong account; would be remade before launch).
**Touches:** Stripe (Big Wave), .dev.vars (local, not committed), src/billing/plans.ts (unchanged)

## D-033 · 2026-12-18 · deploy
**Status:** accepted
**Decision:** First production deploy, on Rob's go: Worker `proofline` at https://proofline.redfour.workers.dev on Rob's Cloudflare account (redfour subdomain), with D1 `proofline` (migrations 0000 to 0004 applied) and R2 `proofline-files`. Secrets set from a one-off file that was then deleted: new auth and AI-key secrets, Resend sending as Rob Conery <rob@bigwave.style> (domain verified), Google sign-in, Stripe live (Big Wave, D-032) with a webhook endpoint for subscription created, updated and deleted (we_1Uo7qT2AbNLy7HImJOypSV9a). ANTHROPIC_API_KEY is blank, so Ask runs in practice mode until a company connects its own key. Checked live: pages, assets and OAuth metadata answer 200, the webhook refuses unsigned calls, and a sign-in code was delivered.
**Open:** Google redirect https://proofline.redfour.workers.dev/api/auth/callback/google must be added in Google Cloud; a custom domain later means updating BETTER_AUTH_URL, the Google redirect and the Stripe webhook URL; the footer still shows hello@proofline.example and the prices are still D-018 proposals.
**Why:** Rob on Dec 18: "Configure Cloudflare. Go ahead and deploy it."
**Touches:** Cloudflare, Stripe (Big Wave), Resend

## D-034 · 2026-12-18 · deploy
**Status:** accepted
**Decision:** Proofline runs at https://proofline.tools (Rob's domain, a zone on the same Cloudflare account), set as the Worker's custom domain in `cloudflare.config.ts`. The workers.dev address is off. BETTER_AUTH_URL is https://proofline.tools and the Stripe webhook (we_1Uo7qT2AbNLy7HImJOypSV9a) now posts to https://proofline.tools/api/stripe/webhook. Google sign-in needs https://proofline.tools/api/auth/callback/google added in Google Cloud.
**Why:** Rob on Dec 18: the domain is proofline.tools.
**Touches:** cloudflare.config.ts, Worker secret BETTER_AUTH_URL, Stripe webhook

## D-035 · 2026-12-18 · feature
**Status:** accepted
**Supersedes:** D-026 (practice mode only)
**Decision:** Proofline is presented as a product you run with your AI, and new people get a walkthrough with help always in reach.
- **Ask only with AI.** Ask (nav item, phone-bar button, page, links, stream) exists only when the company has a working model: its own Claude or ChatGPT key, or the app-wide key. Practice mode is gone (`PracticeChat` deleted); with no key `/app/ask` sends people to Connect AI and the stream refuses. On the phone bar, "Add AI" (Connect AI) takes Ask's middle place until then. Rules: `askIsOn` and `hasAi` in `src/core/ai/model.ts`.
- **"Hook up your AI" everywhere until it is.** A person "has AI" when Ask is on, or when their own assistant is connected with the connector (a live OAuth grant, or an API key of theirs that has been used). Until then every app page shows a banner: "Proofline won't work the way it's meant to until you hook up your AI", with a Hook up my AI button. The welcome page shows the three setup steps (set up, hook up your AI, take the tour); the Help page opens with the same note; the landing page has a "Made for your AI" band.
- **Connect AI reordered.** The connector (MCP) is section 1, "start here"; the built-in key is section 2. With nothing connected a dark "One step left" card leads the page.
- **First-run walkthrough.** Six illustrated cards in a modal: welcome (sample-aware), how a month works, the floor, the inbox, hook up your AI (with a Hook up my AI button, or "Your AI is hooked up" once it is), and help. A proof gauge fills as you go; skippable at any point. It opens by itself the first time someone reaches the app (owners after setup, invited staff on first visit) and is remembered per person in a new `tour` table (`FinishTour`, `TourSeen`, migration 0005). `/app?tour=1` reopens it.
- **Help always in reach.** A round "?" Help button floats in the corner of every app page (above the phone bar; hidden on Ask, which has its own question bar). It opens a panel: take the tour again, read the help guide, hook up your AI (until connected) and email a real person.
**Why:** Rob on Dec 18: "If the user doesn't add AI then I don't want to show anything related to Ask. Also make sure that during setup and all over the site, it just says the site won't really work the way it's intended unless they hook up their AI tools to it using the connector." And: a fun walkthrough for non-technical people from first setup, and make sure they always know help is available.
**Alternatives:** Keeping practice mode as a demo (rejected by Rob: no Ask without AI). Counting AI per company instead of per person (rejected: a floor worker with no key and no assistant of their own still has nothing). Remembering the tour in the browser only (rejected: it would replay on every new device).
**Open:** The help panel and Help page email address is still the placeholder hello@proofline.example (Rob to choose the real one).
**Touches:** src/core/ai/model.ts, src/core/account/{ports,queries,commands}.ts, src/adapters/d1/users.ts, src/adapters/ai/practice-chat.ts (deleted), src/db/schema.ts, migrations/0005_tour.sql, src/wiring.ts, src/app/lib/ai.ts, src/components/app/guide.tsx, src/app/app/layout.tsx, src/app/app/actions.ts, src/app/app/ask/, src/app/app/connect/page.tsx, src/app/welcome/page.tsx, src/app/help/page.tsx, src/app/page.tsx

## D-036 · 2026-12-18 · feature
**Status:** accepted
**Decision:** The contact and help email across the site (footer, Help page, About, the Help panel) is rob@bigwave.style, replacing the hello@proofline.example placeholder. Closes D-035's open item.
**Why:** Rob on Dec 18 picked it; it is the address Proofline already sends email from.
**Touches:** src/components/site/site-footer.tsx

## D-037 · 2026-12-18 · deploy
**Status:** accepted
**Decision:** Deployed D-035 and D-036 to https://proofline.tools on Rob's go. Migration 0005 (the `tour` table) was applied to the live D1 database before the code went up.
**Why:** Rob on Dec 18: "Let's deploy!"
**Touches:** Cloudflare (Worker proofline, D1 proofline)

## D-038 · 2026-12-18 · billing
**Status:** accepted
**Decision:** Sign-up is a 7-day free trial with the card taken at the start, in Stripe's embedded checkout inside Proofline (`/subscribe`, `ui_mode=embedded_page`, API pinned to 2026-12-16.endive). Billing belongs to the company, not the person: one subscription row per company (`subscription.org_id`, migrations 0006 and 0007), one Stripe customer per company, the owner pays and the whole team is covered. Flow: sign in → set up the distillery → pick a size → card → trial starts and the app opens on Setup. Access rules (`accessFor` in core/billing): the sample distillery and comped companies are always open; trialing, active and past_due are open; no trial yet ("unpaid") or cancelled, unpaid and expired ("lapsed") are read-only. Read-only is enforced in `must()` for log, approve, close, invoice and setup, for the screens, server actions and the MCP server alike; team and billing stay open so the owner can fix it, and nothing is deleted. A company that already used its trial pays from day one when it comes back. The app header shows "Trial · N days left" (warm in the last two days); Stripe's `customer.subscription.trial_will_end` (three days before) emails the owner through Resend. Companies set up by an address in ADMIN_EMAILS are comped (Rob's own); the design partner is comped by setting `org.comped` (D-007).
**Why:** Rob on Dec 18: a 7-day trial and embedded checkout; card at the start; read-only after, not locked.
**Alternatives:** No card until day 7 (more sign-ups, fewer conversions); locking the account instead of read-only.
**Touches:** src/core/billing/, src/core/tenancy/model.ts, src/adapters/stripe/stripe-gateway.ts, src/adapters/d1/billing.ts, src/db/schema.ts, migrations/0006_drop_user_subscription.sql, migrations/0007_company_subscription.sql, src/app/subscribe/, src/app/account/, src/app/app/layout.tsx, src/components/app/plan-banner.tsx, src/app/lib/company.ts, src/app/lib/mcp/context.ts, cloudflare.config.ts (STRIPE_PUBLISHABLE_KEY, ADMIN_EMAILS), package.json (@stripe/stripe-js, @stripe/react-stripe-js)

## D-039 · 2026-12-18 · feature
**Status:** accepted
**Decision:** An admin area at `/admin` for addresses in ADMIN_EMAILS (anyone else gets a 404; an "Admin" link shows in the app header for admins). It shows monthly revenue (paying companies at their plan price), companies in trial and their trial value, free and read-only counts, and trials ending in the next 7 days. Each real distillery (sample ones excluded) has: make it free or paying (`org.comped`), add 7, 14 or 30 days to a running trial (Stripe `trial_end`, no proration), change size (swaps the subscription's price, no proration, since the portal can't switch sizes), and open the customer in Stripe. Invites: Rob emails a distiller a sign-up link from his own address with an optional note, offering a 7, 14, 30 or 60-day trial or "free for good" (design partner). When someone sets up a distillery with that address, the invite is marked accepted with the company; a free invite comps the company and skips checkout, a trial invite sets the trial length at checkout (only for a first subscription). Invites live in `admin_invite` (migration 0008). Every admin command checks the admin list in core, and Stripe changes are applied to our subscription row straight away through the same path as the webhook.
**Why:** Rob on Dec 18: "admin tools for me too. Invites upgrades and whatever makes sense".
**Alternatives:** Doing it all in the Stripe dashboard and D1 by hand; promo codes for longer trials (no way to comp, and the invite would not show who signed up).
**Touches:** src/core/admin/, src/adapters/d1/admin.ts, src/adapters/stripe/stripe-gateway.ts (setTrialEnd, changePrice), src/core/billing/ (PaymentGateway, StartCheckout trialDays), src/db/schema.ts, migrations/0008_admin_invite.sql, src/wiring.ts, src/app/admin/, src/app/lib/admin.ts, src/app/app/actions.ts, src/app/subscribe/, src/app/app/layout.tsx

## D-040 · 2026-12-18 · feature
**Status:** accepted
**Decision:** Links to proofline.tools share with a card (`public/og.jpg`, 1200×630): dark still-house ground with the copper and amber glow, the logo, "Close your distillery's month in an afternoon." (afternoon in spirit amber), "TTB reports for US craft distilleries that you can trace line by line.", the four form numbers, "proofline.tools · 7 days free", and real screens from the sample distillery (the inbox in a browser window, the floor on a phone). Open Graph and Twitter `summary_large_image` tags are set once in the root layout with `metadataBase` from BETTER_AUTH_URL, so every page shares the same card and title; no fixed `og:url`, so a shared page keeps its own address. Four matching framed screenshots (inbox, reports, barrels, floor, 2400×1500) are for posts; they live in the shared OpenBot folder, and the sources to rebuild everything are in `docs/brand/share-card/`. While shooting, a phone-only 32px gap above the main content (an empty nav slot still taking a grid gap) was fixed in the app layout.
**Why:** Rob on Dec 18: "a really sharp and beautiful social share card… and screenshots that look amazing".
**Alternatives:** A per-page generated card (more moving parts for a site with one public page that matters); a text-only card without the product.
**Touches:** public/og.jpg, src/app/layout.tsx, src/app/app/layout.tsx, docs/brand/share-card/

## D-041 · 2026-12-25 · billing
**Status:** accepted
**Decision:** The founding price is capped at ten paying distilleries. A place is taken when checkout completes with a card (status trialing, active or past_due on a `founding-*` plan) and comes back when the trial ends unpaid or the subscription ends. Free companies don't use one. After ten, new sign-ups pay the full price of the same four sizes: $150, $300, $500 and $800 a month (`full-1` to `full-4`). Founders keep their price and the three-year lock. The cap is enforced on the server: opening a founding checkout first holds a place in `founding_hold`, counted and written in one SQL statement so two distilleries can't both get the last one. The hold lasts 45 minutes; the Stripe checkout closes after 31. While the last place is held, others see the full price and are told it may open again. The pricing section, the subscribe page and /admin show the real count, read on every visit. An admin size change keeps the kind of price a company has. Four live prices were added to the Proofline product in Big Wave's Stripe account, lookup keys `proofline_full_1` to `_4`; the founding prices are unchanged.
**Why:** Rob on Dec 25: "Yeah cap the founder thing." Closes the seat limit part of D-010.
**Alternatives:** Counting at the webhook and moving an eleventh sign-up to the full price (charges someone a price they didn't agree to). A Stripe coupon with a redemption limit (frees nothing when a trial ends unpaid).
**Touches:** src/billing/plans.ts, src/core/billing/, src/core/admin/commands.ts, src/adapters/d1/billing.ts, src/adapters/d1/testing/sqlite.ts, src/adapters/stripe/stripe-gateway.ts, src/db/schema.ts, migrations/0009, src/app/{page,subscribe,admin,account,help,terms}, cloudflare.config.ts, Stripe (Big Wave)

## D-042 · 2026-12-25 · data
**Status:** accepted
**Decision:** Gauging uses the TTB Gauging Manual's own tables, kept as data: Table 1 (true proof for every reading from 1 to 100 °F) and Table 7 (volume correction, 18 to 100 °F). They were read from TTB's scans; cells the reader was unsure of (301) were read by eye, and every row and column was checked for smoothness. TTB's worked example (80.32 proof at 68.36 °F is 76.6) is a test. The four reports now use the parts, line numbers and wording printed on the current forms: 5110.40 (09/2025), 5110.11 (01/2009), 5110.28 (03/2016) and 5000.24sm (12/2026). The mapping carries a version and `reviewedBy`, which stays empty and shows "Expert review pending" until a real person signs off. A closed month stores its lines and the mapping version, so a later change never alters it. Opening balances dated in the ledger's first month count as on hand on the first; later ones as found stock.
**Why:** Rob on Dec 25: "I'd rather add the unbuilt stuff." The home page promises the manual's tables and exact lines (P-031, P-060).
**Alternatives:** A density formula instead of the tables (close, but not what TTB publishes). Keeping the simplified lines until the consultant's review.
**Touches:** src/core/gauging/, src/core/reports/, src/core/close/, src/app/app/close/[month]/page.tsx, docs/guides/form-mapping.md

## D-043 · 2026-12-25 · feature
**Status:** accepted
**Decision:** Moving from another system happens on one page, `/app/switch`, in order: the last month filed, that month's files, the comparison, the opening balances, the old system set to read-only, and the finish. Files are Excel or CSV in any column order, up to 5 MB; the column guess is fixed on the page and there is no format per vendor, because Ekos lets each customer build their own export. Every row is ready, in conflict, unmatched or left out, and nothing posts while a row is unsettled. Replay files never touch the ledger. A cause is only suggested when the numbers show it (rounding, a total carrying its parts, the same amount on another line, one entry of that size); otherwise a person writes it. A line with a number in the rebuilt month has to be typed from the filed report too, so a gap can't hide. The opening balances must equal the filed closing lines, or the rebuilt ones where the filed line has a known mistake. An import posts as one unit and can be undone as one: each entry is reversed and the file comes back to change.
**Why:** Rob on Dec 25: "I'd rather add the unbuilt stuff." No real Ekos export has been seen yet, so the reader is general and tested on made-up files.
**Alternatives:** A fixed Ekos template (unknown until the design partner's export arrives). Posting replays to a second company (leaves junk data behind).
**Touches:** src/core/migration/, src/adapters/d1/migration.ts, src/adapters/system/spreadsheet.ts, src/db/schema.ts, migrations/0010, src/app/app/switch/, next.config.ts (6 MB action limit)

## D-044 · 2026-12-25 · feature
**Status:** accepted
**Decision:** "Export everything" on the Account page downloads one zip: the ledger with names, barrels, what is on hand, every report line by month, a sheet per kind of stored record, and all records as one JSON file. Owner and back office can do it, on any plan and on none: `export` is a permission of its own that read-only never takes away. Nothing is deleted when a plan ends, so a cancelled company keeps read access and the export, well past the 12 months the site promises. Secrets (sign-ins, API keys, tokens, card details) stay out. A test fails when a new table of a company is neither exported nor left out on purpose.
**Why:** Rob on Dec 25: "I'd rather add the unbuilt stuff." The home page promises a full export any time.
**Touches:** src/core/export/, src/core/tenancy/model.ts, src/adapters/d1/export.ts, src/adapters/system/zip.ts, src/app/app/export/route.ts, src/app/account/page.tsx

## D-045 · 2026-12-25 · architecture
**Status:** accepted
**Decision:** The floor works with no signal. A service worker keeps the floor page and its files; every floor form saves what is typed on the phone and, when submitted, goes into an outbox in IndexedDB that sends to `/app/floor/sync`. Entries carry an id made on the phone and the ledger event ids come from it, so sending twice records once. An entry the server refuses (closed month, barrel already filled) stays on the phone under "Needs a look" with the reason, to try again or discard. Unsent entries survive sign-out and a company switch; only the person who made them sees or sends them. The installed app opens on the floor. The ten floor server actions are gone; there is one path in. Gauging fields take a temperature: proof and volume are corrected to 60°F with the TTB tables (D-042) and the readings stay on the entry. Work logged in the evening, when UTC is already on the next day, is dated on the phone's own calendar day, so it lands in the month TTB expects. Starting a mash in a closed month is refused.
**Why:** Rob on Dec 25: "I'd rather add the unbuilt stuff." The home page says the floor keeps working offline and saves as you type (P-030).
**Alternatives:** A native app (two more code bases). Last write wins on tank contents (loses entries). Moving the whole ledger to a time zone per facility (larger; only the day of an entry matters to TTB).
**Touches:** src/core/floor/, src/app/app/floor/, src/app/lib/device/, src/components/app/outbox/, public service worker and manifest, src/core/plant/, src/app/lib/mcp/tools.ts

## D-046 · 2026-12-25 · feature
**Status:** accepted
**Decision:** Orders (`/app/orders`) keep bottles by lot until delivery. Each bottling run or opening count is a lot, named by product code and date. An order takes the oldest free bottles unless a person picks the lot, and can't take bottles another order holds. Prices come from the customer's price list, else the product's own price. Marking an order delivered posts the taxpaid removal from its lots and issues the invoice in one step; ids come from the order, so a try that stopped halfway finishes without doubling. Costs (`/app/costs`) follow money through the ledger: grain by the pound into the batch, labor and overhead per proof gallon, a price per new or used barrel, packaging per bottle. Losses leave their cost on what remains. Prices are typed by the owner or back office, by month; earlier months keep the old ones. A figure with a missing price says "or more" and names what is missing. Margin is invoiced sales less cost and federal excise at the reduced rate, by product and kind of customer. The sample distillery comes with an order, a price list and prices.
**Why:** Rob on Dec 25: "I'd rather add the unbuilt stuff." The home page promises distributor orders and cost of goods (P-080 to P-082, P-110).
**Alternatives:** Reading prices off supplier invoices (units and names differ per supplier; a person still has to match them). Expensing losses in the month (hides the angels' share from the bottle price).
**Touches:** src/core/orders/, src/core/costs/, src/adapters/d1/orders.ts, src/db/schema.ts, migrations/0011, src/app/app/orders/, src/app/app/costs/, src/app/app/setup/page.tsx, src/core/sample/model.ts, src/app/lib/mcp/tools.ts

## D-047 · 2026-12-25 · feature
**Status:** accepted
**Decision:** Square and QuickBooks Online connections are built and live in the "Not switched on yet" state: `/app/connections`, with sign-in, matching confirmed by a person, sync every five minutes and a status for each entry. They open when Rob's developer apps exist and seven secrets are set (`docs/guides/square.md`, `docs/guides/quickbooks.md`). Sales on Square come off tasting-room stock, which is apart from the ledger because its tax is paid; a move from bond to the tasting room posts the taxpaid removal. A company that sells straight from bond gets a Reconciler draft instead. QuickBooks gets invoices, bills, and for closed months cost of goods (from D-046) and excise; payments aren't synced. Tokens are sealed with AES-GCM and refreshed in one place (`src/core/connections`). Forms across the app now keep what was typed when a save is refused.
**Why:** Rob on Dec 25: "I'd rather add the unbuilt stuff." Neither service has a developer app yet, so nothing has run against a real account.
**Alternatives:** Waiting for credentials before building. Syncing payments (not asked for; QuickBooks is where money arrives).
**Touches:** src/core/{connections,square,quickbooks}/, src/adapters/{square,quickbooks}/, src/adapters/d1/{connections,square,quickbooks}.ts, src/app/app/connections/, src/app/api/{square,quickbooks}/, src/app/worker.ts, src/db/schema.ts, migrations/0012, cloudflare.config.ts, src/components/app/action-form.tsx

## D-048 · 2026-12-25 · copy
**Status:** accepted
**Decision:** The public pages only claim what works. Square and QuickBooks are described as built and not open until the production secrets are set, and the copy switches by itself then. The expert review is described as still to come until `reviewedBy` names a person. The "written wind-down commitment" and the state report templates came off the home page, because neither exists.
**Why:** Job from Ducks on Dec 25, "make the site true".
**Touches:** src/app/{page,about,privacy,help}
