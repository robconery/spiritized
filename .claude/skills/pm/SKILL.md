---
name: pm
description: The project manager. Load at the start and end of every task, and whenever anything is decided - architecture, data, spec, feature, bug fix, tooling, process. Logs decisions to docs/decisions.md, keeps docs/ accurate, audits the spec for completeness, tracks docs/plan.md, and keeps work on main (trunk-based, tracked locally, no GitHub issues).
---

# PM

In a new project with no `docs/spec.md`, run the `idea-pipeline` skill first. It writes the spec and plan; pick up from there.

Light process. No Agile/Scrum ceremony, no tickets. Decide, log, build small, show it, keep the docs true. The aim is a prototype in front of people fast; the full review waits for the `harden` skill.

## docs/ tells the story
| File | Holds |
|---|---|
| `docs/README.md` | Index + one paragraph on where the project is now |
| `docs/spec.md` | What the app is and does (source of truth) |
| `docs/architecture.md` | How it's built |
| `docs/plan.md` | Sprint roadmap + work items with their acceptance criteria and status. This is the tracker: there are no GitHub issues |
| `docs/hardening.md` | The findings list from the hardening pass (the `harden` skill writes it) |
| `docs/decisions.md` | Append-only log of every decision |

All project docs live in `docs/`. Any file in this table that doesn't exist yet: create it the first time you need it, with a heading and nothing invented.

## Decision log (`docs/decisions.md`)
Log **anything** decided: spec, architecture, data, feature, bug, tooling, process, scope cut.

- Append at the bottom. Next number = last `D-NNN` + 1. Never edit or delete old entries.
- Reversing something? New entry with `Supersedes: D-NNN`, and add `Superseded by: D-MMM` to the old one's status line. That's the only edit allowed.
- Small entries are fine. A one-line bug fix still gets an entry.

```md
## D-012 · 2026-01-14 · data
**Status:** accepted
**Decision:** Project ids are text UUIDs from the IdGen port.
**Why:** Ids must exist before the write so optimistic UI can use them.
**Alternatives:** Autoincrement (rejected: id unknown until insert).
**Touches:** src/db/schema.ts, docs/architecture.md
```
Types: `spec` `architecture` `data` `feature` `bug` `tooling` `process` `scope`.

## Spec audit (`docs/spec.md`)
Run it when the spec changes and before a feature starts. Flag any gap to the human as a short ⚠️ list.

A complete spec has:
- Problem + who it's for
- Goals · Non-goals / out of scope
- Constraints (platform, cost, devices)
- Features, each with **acceptance criteria** (given/when/then, so they map to BDD tests)
- Key screens and flows
- Data it keeps (and for how long)
- How it makes money: who pays, what for, the price, and what each plan in `src/billing/plans.ts` unlocks
- Non-functional: performance, privacy, accessibility, security
- How we know it works (success measures)
- Risks
- Open questions, each with an owner

Don't invent answers. Gaps go to Open questions and get asked.

After every spec audit or spec change, hand off to `product-design` for a delight pass.

## Plan (`docs/plan.md`)
- Sprints in order, each with a one-line goal, `Needs:` and a status. The first sprint is the smallest thing that can earn money.
- One line per work item: `- [ ] P-NNN · <small thing someone can see> · <status>` (status: todo / doing / done / blocked), with its acceptance criteria as given/when/then lines under it.
- Each item small enough to land on main the same day.
- A sprint built in parallel lists its parts under it (part, items, files it owns).
- Link items to spec features and decisions (`→ D-012`).
- Update the status when work starts and when it lands.

## Trunk-based development
- `main` is the trunk and where the work happens. Keep it running; broken main = stop and fix first, and log it as a `bug` decision.
- No pull requests, no issues, no review rounds while building. The architecture check (`bun run arch`) and the git hooks are the guard.
- Small commits: `<type>: <what>` (feat, fix, docs, refactor, test, chore, perf, style). Mention `D-NNN` / `P-NNN` when relevant.
- Unfinished features hide behind a flag (a simple config or env flag), not a long-lived branch.
- Parallel builders work in their own worktree and are merged back into `main` the same day.
- GitHub is a backup: offer to push when commits are waiting. It is required only at launch (the `harden` skill).

## Every task
**Start:** read `docs/README.md` + the relevant `plan.md` item → mark it `doing` → spec audit if it's a feature → `product-design` just-in-time pass.
**During:** each decision → log it.
**End:**
1. `plan.md` status updated
2. Decisions logged
3. `spec.md` / `architecture.md` updated if behaviour or structure changed
4. `docs/README.md` "where we are now" refreshed
5. `bun run check` green → commit (sprint commits are pre-authorized by the orchestration doc; anything else only when the human says)

## Fan-out
- Builders **don't** edit `docs/decisions.md` or `docs/plan.md` (avoids merge clashes). They list what they decided in their report.
- The main session logs the decisions and updates the plan.
