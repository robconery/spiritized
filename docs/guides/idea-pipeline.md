# Start with your idea

Before you write any code, run the idea pipeline. It takes the idea in your head and turns it into a spec and a plan this kit can build from, with three clickable prototypes along the way.

## Run it

Open Claude Code in the project folder and say:

> Run the idea pipeline.

Claude asks you a few questions, then works on its own. A full run takes a while because it does real research. You can leave it and come back.

## What it asks

About you, once (saved to `docs/ideas/profile.md` and reused next time):

- What you do and what you're good at without hiring anyone
- Who already listens to you: a list, a following, past customers, or nobody yet
- How many hours a week you have
- What you won't do: cold sales, support-heavy work, raising money
- Your money goal: side income, a salary, or a $1M/yr business

About the idea:

- The idea, in your words. Ramble.
- Who has the problem, and who pays
- Anything you already know: competitors, a price, people who asked for it
- Whether you've had the problem yourself, and what you tried

Answer "skip" to any question and Claude fills in a sensible default, marked `(assumed)`.

## What it does

1. **Triage.** Researches the idea: who tried it before, competitors and their prices, what people pay today. Three voices (the Buyer, the Skeptic, the Operator) vote it against eight kill criteria. One hit kills it.
2. **Rescue.** If the idea dies, a rescue council pitches five pivots that use the same research and your strengths, and votes them on the same criteria. The best survivor becomes the idea.
3. **Offer.** For an idea that passed or a surviving pivot, the Offer Maker builds the offer: the promise, what the buyer gets, bonuses, a guarantee, names, and the price range the research supports. You set the price.
4. **Pitch.** The Pitch Writer turns the offer into landing page copy in PPPSSS order (Person, Problem, Pain, Story, Struggle, Solution), then the Ask. Nothing is invented: what it can't find goes to open questions.
5. **Expand.** Three voices push the idea in three rounds, then sort it into three directions: Dreamy (big and strange), Confident (six months, premium) and Grounded (first dollar in a week).
6. **Focus.** A one-page brief for each direction, with three features in and the rest saved to `later.md`. Price and pitch come from the offer.
7. **Build.** Three prototypes, one per brief, as plain HTML pages you open in a browser. Any landing page in them uses the pitch copy.
8. **Report.** Everything written up in one file.
9. **Hand-off.** You pick a direction. Claude writes `docs/spec.md` and `docs/plan.md` from it, logs the choice in `docs/decisions.md`, and the first sprint is the smallest thing that earns money, with the pitch copy on the kit's landing page and the offer's plans in `src/billing/plans.ts`.

## What you get

```
docs/ideas/
  README.md                 every run, newest last
  profile.md                about you
  <idea>/
    input.md                your answers, in your words
    research.md             sources included
    verdict.md              or obituary.md and rescue.md
    offer.md                the offer, when the idea survives
    landing.md              landing page copy, PPPSSS
    expand.md
    directions.md
    report.md               start here
    1-dreamy/               brief.md, later.md, notes.md, prototype/index.html
    2-confident/
    3-grounded/
docs/spec.md                after you pick a direction
docs/plan.md
docs/decisions.md
```

Open the prototypes with `open docs/ideas/<idea>/*/prototype/index.html`. They are sketches and never touch `src/`.

Everything stays in this project. Nothing is published anywhere.

## After the pipeline

Read `docs/spec.md` and answer the open questions at the bottom. Then tell Claude "go" to start sprint 1. Claude builds it straight on `main` and shows you something you can click at the end of each sprint. The full review and test pass comes later, once, when you say "launch". See [Building with Claude Code](claude-code.md).

Got another idea? Run the pipeline again. Each run gets its own folder.
