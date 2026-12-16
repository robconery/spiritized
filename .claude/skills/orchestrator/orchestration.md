# Orchestration

How the app gets built: fast, on `main`, with the architecture enforced by code instead of by reviewers.

The goal is a working, good-looking prototype in front of real people as soon as possible. So the build phase has no review rounds, no test-first ceremony and no GitHub issues, pull requests or labels. Three things keep it from turning into slop, and all three are automatic:

- **The skills** say how each kind of file is written (`architecture`, `drizzle-d1`, `vinext-react`, `cloudflare`, the design skills).
- **The architecture check** (`bun run arch`) enforces hexagonal-lite and command-query separation. It runs after every edit, before any turn ends and before every commit.
- **The design skills** must be loaded before any UI file is touched (the edit hook checks).

The full review, the test suite and the refactor happen once, later, in the **hardening pass** (the `harden` skill), right before the app goes live.

| Phase | When | What runs | What doesn't |
|---|---|---|---|
| 🏗️ **Build** | from the first sprint until the human says launch | sprints on `main`, the architecture check, design skills, a walk through the running app, `bun run check` | reviewers, councils, test suites, GitHub issues and PRs |
| 🔒 **Harden** | once, when the human says launch (the `harden` skill) | four councils, one fix-and-refactor pass, the specs, `bun run check:launch`, push, deploy | new features |

## Where the work is tracked
- `docs/plan.md`: the sprints and their work items, with statuses.
- `docs/decisions.md`: every decision, appended.
- Git history on `main`: small commits, `<type>: <what>`.

That's all. No issues, no labels, no pull requests.

## A sprint

### 1. Scope (minutes, not hours)
- Take the next sprint in `plan.md` whose **Needs** are done. Mark it `doing`.
- Cut it to what can be shown today. One line per work item: `- [ ] P-NNN · <small thing someone can see> · todo`, with its acceptance criteria as given/when/then lines under it.
- `product-design` delight pass: 0 to 3 ✨, added as items.
- Open question? Decide, log `D-NNN`, keep going. Only a halt trigger reaches the human.

### 2. Contracts (before any behaviour)
Load `architecture` and `drizzle-d1`. Write what everything else hangs on:
- `src/core/<feature>/ports.ts` and `queries.ts` (interfaces and read-model types), command classes in `commands.ts` whose `execute` throws `new Error("not implemented")`, rules in `model.ts`.
- `src/db/schema.ts` + migration (`bun run db:generate`, then `bun run db:local`).
- Stubs in `src/wiring.ts`, route and action signatures.
- `bun run typecheck && bun run arch` green. Commit `feat: S<NN> contracts`.

### 3. Build
- Build it straight on `main`, loading each area's skill first. Commit small and often.
- **UI:** load the design skills first and follow `docs/design.md` if it exists. Looking good is a requirement of the prototype, not a later polish step. Every screen gets its empty, loading and error states and works at phone size.
- **Tests are light for now.** Write a spec only for a rule in `model.ts` that is easy to get wrong (money, dates, limits, permissions, anything a stranger can upload), with `bdd-testing` loaded. No specs for adapters, pages or wiring yet. Never delete or weaken a spec that exists.
- Billing runs on Stripe **test** keys. Email prints to the console until there is a Resend key. Files go to the local R2 bucket.

**A big sprint, in parallel (optional).** When a sprint has two or more parts that don't touch the same files, commit the contracts, then start one `builder` agent per part with the Agent tool, all in one message, each with `isolation: "worktree"`. The brief names the part's work items and the files it owns. When a builder reports back, read its diff, merge its branch into `main` (`git merge --no-ff <branch>`), and run `bun run check`. Shared files (schema, wiring, ports) were written in step 2, so the parts don't collide. Most sprints don't need this.

### 4. Show it
- `bun run check` (typecheck, lint, arch, tests). Fix what fails.
- Run the app (`bun run dev`) and walk every acceptance criterion by hand at phone and desktop size. Fix what is broken or ugly. This is the only check on behaviour in the build phase, so do it properly.
- Commit. Mark the items and the sprint `done` in `plan.md`. Refresh "where we are now" in `docs/README.md`.
- **Tell the human, in ≤ 6 bullets:** the URL, what to click to see the new thing, what was decided, what's next. Then wait for "keep going" (or their changes), unless they already said to run the whole roadmap unattended.

## Getting it in front of people
- **Back it up.** After the first sprint lands, offer once to push to a private GitHub repo (`gh repo create <name> --private --source . --push`). After that, offer `git push` at the end of a sprint when commits are waiting. That is all GitHub is used for.
- **Share it.** When the human wants testers to see it, deploy the prototype (`cloudflare` skill and `docs/guides/deploy.md`; they log in to Cloudflare and set the secrets). Stripe stays on test keys. Say plainly that it has not been hardened.
- **Launch it.** Real users, real money: the `harden` skill first, always.

## Stop and ask the human when
1. It needs something only they can do: a login, a secret or API key, an account, money, a remote resource.
2. An action would change remote or production data destructively.
3. Two spec statements contradict and either choice would be costly to reverse.
4. The architecture check can't be satisfied without breaking a rule. Never weaken the check to get past it.

Anything else: decide, log it, keep going.

## What is enforced, and where
Five small scripts. Everything else is guidance in the skills.

| Where | What it does |
|---|---|
| Claude Code, after every edit to `src/` | runs the architecture check on that file; a broken rule comes straight back with what to do instead |
| Claude Code, before a turn ends (yours and any subagent's) | runs the architecture check on the whole project |
| Claude Code, before an edit to a UI file | checks the design skills are loaded (`UI_SKILLS` in `.claude/hooks/lib.mjs`) |
| Claude Code, at session start | two lines of orientation; nudges toward the idea pipeline and a GitHub backup |
| git `pre-commit` (turned on by `bun install`) | no `.env`/`.dev.vars`, no secret-looking strings, architecture check |

CI runs `bun run check` on every push.

## Budgets
Targets to build toward. They are measured in the hardening pass, not per sprint.
- Click or tap → visible feedback < 100 ms (optimistic UI where it fits).
- Any page: client JS < 150 KB as served (brotli); LCP < 2.5 s on a mid-range phone on 4G.
- Worker request CPU p95 < 10 ms. D1 queries index-backed, ≤ 3 per request.
- Commands report through the `Logger` port. No secrets or personal data in logs.

## Commits
- Trunk-based. `main` is where the work happens. Keep it running: if it breaks, fix it before anything else.
- `<type>: <what>` (feat, fix, test, docs, refactor, chore). Mention `P-NNN` / `D-NNN` when it helps.
- Commits are pre-authorized by this doc. Pushes and deploys happen when the human says yes.
- Unfinished features hide behind a simple flag, not a long-lived branch.
