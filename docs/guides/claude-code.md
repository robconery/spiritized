# Building with Claude Code

The `.claude/` folder teaches [Claude Code](https://claude.com/claude-code) how this project is built, so it adds features the same way every time: ports in core, adapters outside, commands and queries kept apart, decisions logged. Open the project in Claude Code and describe the feature you want.

## How the work goes

The kit is set up to get a prototype in front of people quickly, without building a mess.

1. **Idea.** The idea pipeline tests your idea, works out how it makes money, and writes the spec and plan.
2. **Build.** Say "go". Claude builds one sprint at a time, straight on `main`, and shows you something you can click at the end of each. There are no review rounds, no pull requests and no GitHub issues. Two things keep the quality up: the design skills, which Claude must load before it touches any screen, and the architecture check, which runs after every edit.
3. **Share.** Deploy the prototype for testers whenever you like. Stripe stays on test keys.
4. **Harden.** When you are ready for real users, say "launch". Four review councils go through the whole app, Claude fixes and refactors everything they find in one pass and writes the tests, and a stricter gate has to pass before the deploy.

GitHub is a backup. Claude offers to push when commits are waiting, and it is only required at launch.

## What Claude reads

- **`CLAUDE.md`** at the root holds the stack, the commands, the layout and the rules. Claude reads it at the start of every session.
- **Skills** in `.claude/skills/`. Each one is a short guide Claude loads before it works in that area.

| Skill | Claude loads it when |
| --- | --- |
| `pm` | A task starts or ends, or something is decided. It keeps `docs/spec.md`, `docs/plan.md` and `docs/decisions.md` current |
| `product-design` | You discuss the spec or start a feature. It looks for small touches people will like |
| `architecture` | Adding a feature, command, query, port, adapter or wiring |
| `bdd-testing` | Writing or changing a test |
| `vinext-react` | Building routes, pages, server actions or client components |
| `drizzle-d1` | Changing the schema, writing migrations or D1 adapters |
| `cloudflare` | Touching bindings, secrets, `cloudflare.config.ts` or deploys |
| `design-taste-frontend`, `interface-design` | Before any UI work, so screens look finished from the first sprint |
| `orchestrator` | Only when you say go. It builds the sprint plan in `docs/plan.md` |
| `harden` | Only when you say launch. The full review, test and refactor pass |

## Hooks

The hooks in `.claude/hooks/` run around Claude's tool calls and enforce the rules. They check that the design skills are loaded before UI work, and run the architecture check (`bun run arch`) after every edit and before Claude finishes a turn. If an edit breaks a layer rule or mixes a command with a query, Claude is told at once and fixes it. When a hook blocks Claude, the message says why. Fix the cause rather than working around it.

For UI work, the edit hook asks for the design skills listed in `UI_SKILLS` in `.claude/hooks/lib.mjs`, if you have them installed. Edit that list to match the skills you use.

There are four of them, each a few lines of JavaScript: one at session start, one before UI edits, one after edits and one when Claude finishes. Git has one more, a pre-commit hook that `bun install` turns on.

## The builder and the councils

Most sprints Claude builds itself. When a sprint has parts that don't touch the same files, it can start `builder` agents (`.claude/agents/builder.md`), one per part, each working in its own Git worktree, and merge their work back into `main`. This uses Claude Code's own subagents; there is nothing extra to install.

Four review councils do the hardening pass. You can also ask for one by name at any time ("run the security council") and you get a review where every finding comes with a repro:

- `security-council`: access control, injection, secrets, webhooks, rate limits
- `performance-council`: N+1 queries, caching, unbounded queries, indexes
- `quality-council`: misleading names, tests that can't fail, error handling
- `chaos-council`: time zones, numbers, Unicode, boundaries, outside services failing

Their checklists are in `.claude/councils/` and the three reviewer voices in `.claude/members/`.

## Where the work is tracked

In the project, not on GitHub: `docs/plan.md` holds the sprints and their work items, `docs/decisions.md` holds every decision, and `docs/hardening.md` holds the review findings once you harden.

## A good first prompt

> Run the idea pipeline.

It interviews you, tests the idea and writes `docs/spec.md` and `docs/plan.md` for you. See [Start with your idea](idea-pipeline.md). Already know exactly what you're building? Skip it:

> Read CLAUDE.md. I'm building a tool that lets freelancers send invoices. Write docs/spec.md with me, then plan the first sprint: create an invoice, list my invoices, mark one paid.

## Make it yours

Everything in `.claude/` is plain Markdown and small scripts. Change the rules to match how you work, and Claude follows the new ones next session.
