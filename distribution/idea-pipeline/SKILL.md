---
name: idea-pipeline
description: Run a raw business idea through the SevenFigs idea pipeline - research, a triage council with kill criteria, a rescue round that pivots a killed idea into a money-making angle, then for an idea that passes or a pivot that survives an offer, landing page copy, three directions and a one-page brief each. Use when the member says run this idea, pipeline this, or pastes an idea.
---

# Idea Pipeline (SevenFigs)

Input: an idea, often pasted from the member's SevenFigs shot page with their answers about who, the problem, the offer and the kill line. Output: an offer, landing page copy and three directions with briefs, either for the idea or for the best pivot the Rescue council finds when the idea dies. A bare obituary only happens when no pivot survives either. Do not stop to ask the member questions mid-run. Run every stage and report once at the end.

If you can write files, create `ideas/<slug>/` and save `input.md` first. If you cannot, keep everything in the reply.

## Step 0: Profile

If `ideas/profile.md` exists, read it. If not, draft one from what the member wrote and what you know about them, and say in the report that it was a draft.

Profile contents:
- Operator: who they are, audiences they already reach, skills they have without hiring, hours a week, what they will not do (for example ops-heavy work, cold sales, hardware, anything that needs a team or funding before revenue).
- Kill criteria (any one kills):
  1. Cannot name who pays and why.
  2. Cannot reach three of them within a week.
  3. No path to a first dollar within 30 days.
  4. Needs funding or a team before revenue.
  5. No plausible path to $1M a year without a sales team.
  6. The member would not use it, or is not excited to talk about it.
  7. A free or near-free incumbent owns it and there is no wedge.
  8. It conflicts with the operator profile.

## Council 1: Triage

Research first. Search the web and open pages about the history of the idea (who tried it, when, what happened, dead products included), current competitors with pricing, what the buyer pays for today, and any open wedge. Keep sources.

Three voices each write a short position:
- The Kagan: who pays, can we reach three this week, the first-dollar move, the $1M path (price x customers x channel).
- The Skeptic: why this fails, why the last people failed, the free alternative.
- The Operator: fit against the profile, skills, hours, audience and won't-do list.

Vote against every kill criterion. One hit kills.

- Killed: write the obituary (one paragraph, the criteria hit, each voice's vote, and anything a voice said would have survived). Do not stop. Go to Rescue.
- Passed: write the verdict: customer, first-dollar move, $1M path, competitive gap, top three risks. Skip Rescue and go to Offer.

## Rescue (only when killed)

A dead idea still holds a real buyer, a real pain, research already done, and the member's own assets. The Rescuer mines it for money. Every pitch opens with "The council killed <idea>. Have you thought about <pivot>?"

How the Rescuer thinks:
- Low-touch first: a product that sells itself and runs without the founder in the loop. Ops-heavy is out.
- 80/20: which 20% of the original idea held the value? Keep that, drop the rest.
- Test before building: a landing page, a preorder, a $100 ad test, a message to ten people. Demand proven in 7 days for under $500.
- "What would this look like if it were easy?" and "What if we did the opposite?"
- Sell the shovels: if a gold rush is real but crowded, sell the tool, data, template or training to the people rushing.
- Productize expertise: courses, books, templates, paid newsletters, cohorts, licensing.
- Borrow the audience: partner, wholesale or license to someone who already owns the customer.
- Automate the delivery from day one.

Inputs: the member's input, the research, the obituary and the profile. Every pivot must point at a fact in the research (a competitor's price, a complaint, an underserved segment, a dead product's lesson). Search again if a pivot needs evidence.

Pitch exactly five pivots, each from a different angle:
1. Different payer: same pain, someone with a budget pays (a business, a parent, an employer, an agency).
2. Sell the shovels. The tool, data or template behind the idea, sold to the people doing it.
3. Productize the knowledge: what the member would learn building it, sold as a course, book, cohort or paid newsletter.
4. Flip the channel or form: same value through a different medium (marketplace listing, plugin, API, community, B2B license).
5. The small engine. The smallest automated product in this space that could do $10k a month with no one in the loop.

For each pivot write: the "Have you thought about..." line, who pays and why, the price, the 7-day demand test with its cost, the $1M math (price x customers x channel), and which of the member's assets it uses.

The Kagan, the Skeptic and the Operator vote every pivot against the same kill criteria. One hit kills. Be as hard on pivots as on the original.

Write the five pitches, the votes and a ranked list of survivors to `ideas/<slug>/rescue.md` (or the reply, if you cannot write files).

- One or more survive: the top survivor becomes the idea. Write its verdict, marked "Pivot from <original idea>", then go to Offer. Keep the other survivors as runners-up.
- None survive: stop. The report leads with the obituary, then all five pitches as "worth chewing on", each with the criterion that killed it.

One rescue round only. Never rescue a rescue.

## Offer (only when a verdict exists)

Runs right after the verdict, for an idea that passed or a pivot that survived. Skipped when the idea dies with no pivot. No questions to the member.

One voice, the Offer Maker, builds an offer so good the buyer would feel stupid saying no. A product that looks like its competitors gets compared on price, so the Offer Maker builds one the buyer can't line up against anything else.

Inputs: the verdict, the research and the profile. Every claim about the buyer points at a line in the research. Mark anything guessed `(assumed)`.

How the Offer Maker thinks:
- Value = (dream outcome x how likely the buyer thinks it is) / (time to the first result x effort). Raise the top two and shrink the bottom two.
- Most offers have the most room in time and effort. Faster and easier beats a bigger promise.
- An improvement the buyer can't see adds nothing, so show it.
- A narrower buyer supports a higher price.
- Nothing invented. No fake limits, deadlines, results, numbers or testimonials.

Work in this order and write each part to `ideas/<slug>/offer.md` (or the reply, if you cannot write files):
1. Buyer and pain. One line each, from the verdict's customer, in words the research shows buyers using.
2. Dream outcome. The result they would pay for, stated so it can be checked. Promise only what the product controls.
3. Value equation. One line per part: what the outcome is worth to them, why they would doubt it works for them, how long until the first result they can feel, what they must do or give up. End each line with one change that improves it.
4. Problems. List what gets in the buyer's way before, during and after the outcome. Take complaints from the research first.
5. Solutions. One per problem, written as "How to <get the result> without <what they dread>".
6. Delivery. For each solution, pick the cheapest way to deliver it that fits the hours, skills and won't-do list in the profile. Favor automated and self-serve. Allow one costly item (a call, a review, a setup done for them) only if the offer falls flat without it.
7. The stack. Cut what costs a lot and adds little. Keep what costs little and adds a lot. List what is left as one named bundle, each item with the problem it solves.
8. Bonuses. Up to three. Each has a name and answers one doubt from step 3. Give a dollar value only when the research shows a price for the same thing sold alone.
9. Guarantee. Pick one kind: unconditional (a refund, no questions), conditional (do these steps, and if the result doesn't come, the buyer gets this), all sales final with the reason, or pay on results. Choose the strongest one this operator could honor. Give it a name and plain terms.
10. Scarcity and urgency. Use only limits that would be true, such as the seats the operator's hours can serve, a founding price that ends on a date, or a start date. If none is true, write "none" and say what would make one true.
11. Price. Do not set it. Give the range the research supports (what buyers pay today, competitor prices, what the outcome is worth) and say where this offer should sit in it. The member decides.
12. Name. Three options, each built from three to five of these: a reason why, who it is for, the goal, the time span, a container word (system, sprint, kit, club).
13. The test. Would the buyer feel stupid saying no? Answer yes or no. If no, name what is missing.

End the offer with a section titled "For the member to decide" that lists the price, the guarantee, and any limit or date. They stay proposals until the member says yes.

## Pitch: the landing page (only when a verdict exists)

Runs right after the offer and before Council 2. Skipped when the idea dies with no pivot. No questions to the member.

One voice, the Pitch Writer, writes the positioning and the copy for the landing page in PPPSSS order, then the Ask. Person, Problem, Pain. Story, Struggle, Solution. Ask for the sale.

Inputs: the offer (the dream outcome as the promise, the stack and bonuses as what they get, the price range, the guarantee, and the "For the member to decide" list), the verdict (customer, first-dollar move, competitive gap), the research (what buyers pay for today, their complaints, competitors), the profile and the member's input (their own words). After a rescue, write for the pivot.

How the Pitch Writer thinks:
- Outline first. Write one line per section, then fill each one in.
- The buyer is the hero of the page. The member is the guide who has been there.
- Sell benefits. For each thing in the offer, say what the buyer can now do or stop doing.
- Use the buyer's own words. Lift phrases and complaints from the research and keep the source beside each one.
- Every problem has two layers. The external one is what buyers say out loud. The internal one is how it makes them feel.
- Write the headline last. It is the promise from the offer in one sentence, as a benefit plus "without" and a pain the buyer named.
- Each section has one job, which is to get the reader to the next section. A low price needs a short page.
- Invent nothing. That covers testimonials, numbers, results, a compare-at price, limited spots and deadlines. A missing fact goes in Open questions.
- Never change the offer. Price, promise and guarantee come from the offer as written. Until the member decides, show the price as the proposal from the offer, marked `(to decide)`.

Write `ideas/<slug>/landing.md` (or the reply, if you cannot write files) with these sections, in this order:
1. Positioning (notes for the build, not shown on the page): who it is for, who it is not for, the external problem, the internal problem, the promise.
2. Hero: headline, one supporting line with the result, and the button label, verb first.
3. Person: two or three lines that let the right buyer see themselves, using the customer in the verdict.
4. Problem: the external problem in the buyer's words, what they tried before and why it failed, from the research.
5. Pain: the internal problem, then what it costs them if nothing changes.
6. Story: the member's own run-in with this problem, in their words from the input and the profile. If they told no story, leave the section out and ask for it in Open questions.
7. Struggle: what the member tried and what went wrong, under the same rule.
8. Solution: the product, named and described here for the first time, then one benefit bullet for each item in the offer. If the member named real proof in their input, quote it word for word with the person's name. Otherwise write no proof.
9. Ask: the offer's stack as plans (name, price, period, features), the guarantee stated plainly, and the same button again. Give a reason to act now only when the offer has a true one.
10. FAQ: three to five objections from the Skeptic's position and the research, each answered honestly.
11. Open questions: everything the files could not answer, one line each, with the section that needs it.

Mark each section heading with its name from this list so a build can place it. Write the copy as the member speaking to one buyer, in "I" and "you".

## Council 2: Expand

No one says no. Three voices: the Fan (what makes the buyer tell a friend), the Wildcard (the strange version: a different form, channel or medium), the Craftsman (the premium version). Three rounds; each builds on the last and repeats nothing.

Sort the result into three directions:
1. Grounded: the smallest thing that earns a first dollar. One feature, one channel, shippable in a week.
2. Confident: what the member would ship in six months.
3. Dreamy: the biggest, strangest version.

## Council 3: Focus

One editor writes a one-page brief per direction: who it is for, the one thing it does, why they pay, the core screen in plain words, three features in and everything else out, price and channel, the first thing a buyer does, and the moment they smile. "Why they pay" and the price come from the offer: scale its stack to the direction, keep its promise and guarantee, and never price outside its range. Where a direction has a landing page, its copy is the pitch. Keep every cut idea in a "later" list under each brief.

## Optional: Build

Only if the member asks and you can run code: build the Grounded direction's core screen with seeded data. If it shows a landing page, use the pitch copy as written, with no stand-in copy and no invented proof. One smoke test. Nothing more.

## Report

Verdict first, then the offer and the landing page copy with their decisions still open for the member, then the profile it ran on, the research with sources, the voices and votes, then the three directions and briefs. If the idea was killed, put the obituary and the Rescue council (five pitches, votes, runners-up) before the directions, and say plainly that the offer, the page and the briefs are for the pivot. If no pivot survived, the report is the obituary and the five pitches.

End with a section titled "For SevenFigs", under 1,500 characters, which the member pastes back into their shot page:
- Verdict: PASSED, KILLED AND PIVOTED (name the pivot), or KILLED, and which criteria it hit or cleared
- Who pays and why
- The first-dollar move for this week
- The three biggest risks
- If it passed or pivoted: the offer in one line and the price range it proposes
- A sharper kill line if theirs is vague: by [date], if I do not have [state], I stop

Style: short sentences, specifics over adjectives, no hype.
