---
name: "idea-pipeline"
description: "Run first in a new project. Takes the user's raw business idea through a short interview, then a hands-off pipeline: research and triage against kill criteria, a rescue round that pivots a killed idea into a money-making angle, an offer and a sales landing page for an idea that survives, three directions, three briefs and three clickable prototypes. Ends by turning the chosen direction into docs/spec.md and docs/plan.md for this starter kit. Use when the user starts the project, says run this idea, pipeline this, or pastes an idea paragraph."
---

# Idea Pipeline

Input: the user's idea, in their words. Output: research, a verdict, an offer (`offer.md`) and landing page copy (`landing.md`) when the idea survives, three briefs and three working prototypes, all in `docs/ideas/<slug>/`, then a spec and plan the starter kit can build from.

The pipeline has two halves. The interview is a conversation. Everything after it runs hands-off: no questions, no approval pauses, every stage to completion, one report at the end. Then one last question: which direction to build.

Everything stays in this project. Write every file under `docs/ideas/`. Do not publish to any hosted doc tool, artifact service or drive.

## Step 0: Interview

Check for `docs/ideas/profile.md`. If it exists, show the user a two-line summary and ask whether it still holds. If they say yes, skip to the idea questions.

Otherwise ask these, a few at a time, in plain words. Accept short answers. If the user says "skip" or "you pick", write a sensible default and mark it `(assumed)`.

About them (saved to `docs/ideas/profile.md`):
1. What do you do, and what are you good at without hiring anyone?
2. Who already listens to you? (an email list, a following, a community, past customers, a job network, or nobody yet)
3. How many hours a week can you give this?
4. What won't you do? (examples: cold sales calls, support-heavy work, hardware, raising money, hiring)
5. What's the money goal? (side income, replace a salary, a $1M/yr business)

About the idea (saved to `docs/ideas/<slug>/input.md`):
6. Tell me the idea. Ramble. One paragraph is plenty.
7. Who has the problem, and who would pay? Same person or not?
8. Anything you already know: competitors, a price you have in mind, people who asked for it?
9. Have you had this problem yourself? What did you try?

Pick a short kebab-case slug from the idea, create `docs/ideas/<slug>/`, and save `input.md` with the user's answers in their own words.

Write `profile.md` with:
- Operator: skills, audience, hours, won't-do list, money goal.
- Kill criteria (any one kills): (1) can't name who pays and why; (2) can't reach three of them within a week; (3) no path to first dollar within 30 days; (4) needs funding or a team before revenue; (5) no plausible path to the money goal without a sales team; (6) the user wouldn't use it or isn't excited to talk about it; (7) dominated by a free or near-free incumbent with no wedge; (8) conflicts with the operator profile.
- End user: the person who uses the product, from question 7.

Say "Got it. Running the pipeline now; I'll report back when it's done." and go hands-off.

## Council 1: Triage

Research first. If web search is available, use it, and open pages for: the history of the idea (who tried it, when, what happened, dead products included), current competitors with pricing, what the target user pays for today, any open wedge. Save to `research.md` with sources. If there is no web access, write what you know, mark every claim `(unverified)`, and say so in the report.

Three voices each write a short position:
- The Buyer: who pays, can we reach three this week, first dollar, path to the money goal (price x customers x channel).
- The Skeptic: why this fails, why the last people failed, the free alternative.
- The Operator: fit against `profile.md`: skills, hours, audience, won't-do list.

Vote against every kill criterion. One hit kills.

- Killed: write `obituary.md` (one paragraph, the criteria hit, each voice's vote, and anything a voice said would have survived). Do not stop. Go to Council 1b.
- Passed: write `verdict.md` with customer, first-dollar move, path to the money goal, competitive gap, top three risks. Skip Council 1b and go to Council 1c.

## Council 1b: Rescue (only when killed)

A dead idea still holds a real user, a real pain, research already done, and the user's own assets. The Rescuer mines it for money. Every pitch opens with "The council killed <idea>. Have you thought about <pivot>?"

How the Rescuer thinks:
- Low-touch first: a product that sells itself and runs without the founder in the loop. Ops-heavy is out.
- 80/20: which 20% of the original idea held the value? Keep that, drop the rest.
- Test before building: a landing page, a preorder, a $100 ad test, a message to ten people. Demand proven in 7 days for under $500.
- "What would this look like if it were easy?" and "What if we did the opposite?"
- Sell the shovels: if a gold rush is real but crowded, sell the tool, data, template or training to the people rushing.
- Productize expertise: courses, books, templates, paid newsletters, cohorts, licensing.
- Borrow the audience: partner, wholesale or license to someone who already owns the customer.
- Automate the delivery from day one.

Inputs: `input.md`, `research.md`, `obituary.md`, `profile.md`. Every pivot must point at a fact in the research (a competitor's price, a complaint, an underserved segment, a dead product's lesson). Run extra searches if a pivot needs evidence.

Pitch exactly five pivots, each from a different angle:
1. Different payer: same pain, someone with a budget pays (a business, a parent, an employer, an agency).
2. Sell the shovels: the tool, data or template behind the idea, sold to the people doing it.
3. Productize the knowledge: what the user would learn building it, sold as a course, book, cohort or paid newsletter.
4. Flip the channel or form: same value through a different medium (marketplace listing, plugin, API, community, B2B license).
5. The small engine: the smallest automated product in this space that could do $10k/month with no one in the loop.

For each pivot write: the "Have you thought about..." line, who pays and why, price, the 7-day demand test with its cost, the money math (price x customers x channel), and which of the user's assets it uses.

The Buyer, the Skeptic and the Operator vote every pivot against the same kill criteria. One hit kills. Be as hard on pivots as on the original.

Save everything to `rescue.md`: the five pitches, the votes, and a ranked list of survivors.

- One or more survive: the top survivor becomes the idea. Write `verdict.md` for it, marked "Pivot from <original idea>", then continue to Council 1c. Keep the other survivors in `rescue.md` as runners-up.
- None survive: stop. The report leads with the obituary, then all five pitches as "worth chewing on", each with the criterion that killed it. Skip Councils 1c and 1d and go to Report.

One rescue round only. Never rescue a rescue.

## Council 1c: Offer (only when a verdict exists)

Runs right after `verdict.md` is written, for an idea that passed or a pivot that survived. Skipped when the idea dies with no pivot. No questions to the user.

One voice, the Offer Maker, builds an offer so good the buyer would feel stupid saying no. A product that looks like its competitors gets compared on price, so the Offer Maker builds one the buyer can't line up against anything else.

Inputs: `verdict.md`, `research.md`, `profile.md`. Every claim about the buyer points at a line in the research. Mark anything guessed `(assumed)`.

How the Offer Maker thinks:
- Value = (dream outcome x how likely the buyer thinks it is) / (time to the first result x effort). Raise the top two and shrink the bottom two.
- Most offers have the most room in time and effort. Faster and easier beats a bigger promise.
- An improvement the buyer can't see adds nothing, so show it.
- A narrower buyer supports a higher price.
- Nothing invented. No fake limits, deadlines, results, numbers or testimonials.

Work in this order and write each part to `offer.md`:
1. Buyer and pain. One line each, from the verdict's customer, in words the research shows buyers using.
2. Dream outcome. The result they would pay for, stated so it can be checked. Promise only what the product controls.
3. Value equation. One line per part: what the outcome is worth to them, why they would doubt it works for them, how long until the first result they can feel, what they must do or give up. End each line with one change that improves it.
4. Problems. List what gets in the buyer's way before, during and after the outcome. Take complaints from the research first.
5. Solutions. One per problem, written as "How to <get the result> without <what they dread>".
6. Delivery. For each solution, pick the cheapest way to deliver it that fits the hours, skills and won't-do list in `profile.md`. Favor automated and self-serve. Allow one costly item (a call, a review, a setup done for them) only if the offer falls flat without it.
7. The stack. Cut what costs a lot and adds little. Keep what costs little and adds a lot. List what is left as one named bundle, each item with the problem it solves.
8. Bonuses. Up to three. Each has a name and answers one doubt from step 3. Give a dollar value only when the research shows a price for the same thing sold alone.
9. Guarantee. Pick one kind: unconditional (a refund, no questions), conditional (do these steps, and if the result doesn't come, the buyer gets this), all sales final with the reason, or pay on results. Choose the strongest one this operator could honor. Give it a name and plain terms.
10. Scarcity and urgency. Use only limits that would be true, such as the seats the operator's hours can serve, a founding price that ends on a date, or a start date. If none is true, write "none" and say what would make one true.
11. Price. Do not set it. Give the range the research supports (what buyers pay today, competitor prices, what the outcome is worth) and say where this offer should sit in it. The user decides.
12. Name. Three options, each built from three to five of these: a reason why, who it is for, the goal, the time span, a container word (system, sprint, kit, club).
13. The test. Would the buyer feel stupid saying no? Answer yes or no. If no, name what is missing.

End `offer.md` with a section titled "For the user to decide" that lists the price, the guarantee, and any limit or date. They stay proposals until the user says yes.

## Council 1d: Pitch (only when a verdict exists)

Runs right after `offer.md` is written (Council 1c) and before Council 2. Skipped when the idea dies with no pivot. No questions to the user.

One voice, the Pitch Writer, writes the positioning and the copy for the landing page in PPPSSS order, then the Ask. Person, Problem, Pain. Story, Struggle, Solution. Ask for the sale.

Inputs: `offer.md` (the dream outcome as the promise, the stack and bonuses as what they get, the price range, the guarantee, and the "For the user to decide" list), `verdict.md` (customer, first-dollar move, competitive gap), `research.md` (what buyers pay for today, their complaints, competitors), `profile.md` and `input.md` (the user's own words). After a rescue, write for the pivot.

How the Pitch Writer thinks:
- Outline first. Write one line per section, then fill each one in.
- The buyer is the hero of the page. The user is the guide who has been there.
- Sell benefits. For each thing in `offer.md`, say what the buyer can now do or stop doing.
- Use the buyer's own words. Lift phrases and complaints from `research.md` and keep the source beside each one.
- Every problem has two layers. The external one is what buyers say out loud. The internal one is how it makes them feel.
- Write the headline last. It is the promise from `offer.md` in one sentence, as a benefit plus "without" and a pain the buyer named.
- Each section has one job, which is to get the reader to the next section. A low price needs a short page.
- Invent nothing. That covers testimonials, numbers, results, a compare-at price, limited spots and deadlines. A missing fact goes in Open questions.
- Never change the offer. Price, promise and guarantee come from `offer.md` as written. Until the user decides, show the price as the proposal from `offer.md`, marked `(to decide)`.

Write `landing.md` with these sections, in this order:
1. Positioning (notes for the build, not shown on the page): who it is for, who it is not for, the external problem, the internal problem, the promise.
2. Hero: headline, one supporting line with the result, and the button label, verb first. They map to the `h1`, the paragraph and the primary button in `src/app/page.tsx`.
3. Person: two or three lines that let the right buyer see themselves, using the customer in `verdict.md`.
4. Problem: the external problem in the buyer's words, what they tried before and why it failed, from `research.md`.
5. Pain: the internal problem, then what it costs them if nothing changes.
6. Story: the user's own run-in with this problem, in the words of `input.md` and `profile.md`. If the user told no story, leave the section out and ask for it in Open questions.
7. Struggle: what the user tried and what went wrong, under the same rule.
8. Solution: the product, named and described here for the first time, then one benefit bullet for each item in `offer.md`. If the user named real proof in `input.md`, quote it word for word with the person's name. Otherwise write no proof.
9. Ask: the offer's stack as plans, shaped for `src/billing/plans.ts` (name, price, period, features), the guarantee stated plainly, and the same button again. Give a reason to act now only when `offer.md` has a true one.
10. FAQ: three to five objections from the Skeptic's position and `research.md`, each answered honestly.
11. Open questions: everything the files could not answer, one line each, with the section that needs it.

Mark each section heading with its name from this list so a build can place it. Write the copy as the user speaking to one buyer, in "I" and "you".

## Council 2: Expand

No one says no. Three voices: the Fan (what makes the user tell a friend today), the Wildcard (the weird version: different form, channel or medium), the Craftsman (the premium version). Exactly three rounds; each builds on the last and repeats nothing. Save the transcript to `expand.md`.

Sort into three directions and save `directions.md`:
1. Dreamy (aggressive): the biggest, strangest version; a different channel if that's where the energy is.
2. Confident (ambitious): what the user would ship with six months; premium, full feature set.
3. Grounded (conservative): the smallest thing that earns a first dollar; one feature, one channel, shippable in a week.

## Council 3: Focus

One editor writes a one-page brief per direction: who it's for, the one thing it does, why they pay, the core screen described plainly, three features in and everything else out, price and channel, the first user action and the moment of delight. "Why they pay" and the price come from `offer.md`: scale its stack to the direction, keep its promise and guarantee, and never price outside its range. Where a direction has a landing page, its copy is `landing.md`. Cut hard, but keep every cut idea in `later.md` beside each brief.

Files: `1-dreamy/brief.md`, `2-confident/brief.md`, `3-grounded/brief.md`, each with `later.md`.

## Build

Three build agents in parallel, one per brief. Each loads the `design-taste-frontend` and `interface-design` skills (in `.claude/skills/`) before any UI. Looking good is the top requirement. Build the core screen and the three features only. Real interaction, seeded fake data. Where a prototype shows a landing page, its copy comes from `landing.md` (hero, sections, plans, button) and its offer from `offer.md`. Write no stand-in copy and invent no proof.

Each prototype is plain local files: `<n>-<direction>/prototype/index.html`, one self-contained page (inline CSS and JS, no build step) that opens straight from disk. Match the channel: a web app as a single page, a mobile idea as a phone-sized mock, a newsletter as three sample issues plus a landing page.

One smoke test per prototype: it loads, the core action works, nothing throws in the console. Each build writes `notes.md` (how it read the brief, what it skipped, what's next).

These prototypes are throwaway sketches. They do not touch `src/`.

## Report

Write `docs/ideas/<slug>/report.md`, titled "Pipeline run: <idea name>": the verdict first, then the offer (`offer.md`) and the landing page copy (`landing.md`) with their decisions still open for the user, then the profile it ran on, the research, the voices and votes, the three directions, the briefs, and links to each `prototype/index.html`. If the idea was killed, put the obituary and the Rescue council before the directions and say plainly that the prototypes are for the pivot. End with short notes on the run itself.

Add a line for the run to `docs/ideas/README.md` (create it if missing): date, idea, outcome, link to the report.

Tell the user in a few lines: the idea name; passed, killed and pivoted (name the pivot), or killed with no pivot; the path to `report.md`; how to open the prototypes (`open docs/ideas/<slug>/*/prototype/index.html`).

## Hand-off to the build

Ask one question: "Which direction should we build: dreamy, confident or grounded? (or none for now)"

When they pick one:
1. Load the `pm` skill. Write `docs/spec.md` from the chosen brief, `verdict.md`, `research.md`, `offer.md` and `landing.md`, using the spec shape in the `pm` skill. Problem, users, the three features with given/when/then acceptance criteria, price and plans, success measures, risks. Price and plans come from `offer.md`: the stack becomes the plan features, the guarantee is stated as written, and they map to `src/billing/plans.ts` (name, price, period, features). A price, guarantee or limit the user hasn't confirmed stays in Open questions. Anything the brief doesn't answer goes to Open questions, and so do the Open questions in `landing.md`. Do not invent answers.
2. Write `docs/plan.md` in the plan shape in the `pm` skill: the first sprint is the Grounded first-dollar move, whichever direction they picked, so something real and good-looking is in front of people within days. Sprint 1 puts `landing.md` on the kit's landing page: Hero maps to the `h1`, the paragraph and the primary button in `src/app/page.tsx`, the sections follow in order, and Ask maps to `src/billing/plans.ts`. Sections `landing.md` left out (no story told, no proof) stay out. Later sprints follow in the order that earns or teaches the most. No GitHub issues: the plan file is the tracker.
3. Log the choice in `docs/decisions.md` as a `spec` decision pointing at the report.
4. Create `docs/README.md` if missing, with a one-paragraph "where we are" that links the report, spec and plan.
5. Run the `product-design` pass on the new spec.
6. Tell the user what's next: read the spec, answer the open questions, then say "go" to start sprint 1. Say how it goes from here: each sprint ends with something they can click, and the full review and test pass happens once, when they say launch.

If they pick none, stop. The run stays in `docs/ideas/` for later.

Style for everything written: no em-dashes, short sentences, plain words, specifics over adjectives.
