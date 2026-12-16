---
name: orchestrator
description: The sprint runner for the build phase. Load ONLY when the human says to start development (e.g. "go", "start sprint N", "build it", "keep going"). Builds the sprint roadmap in docs/plan.md straight on main, fast - contracts first, then the features, with the architecture check enforced by hooks, no reviews, no GitHub issues or pull requests - and shows the human the result after each sprint.
---

# Orchestrator

The full process is in `orchestration.md` next to this file. Read it before the first sprint.

The aim is a prototype the human can see and share quickly, built on rules that hold: hexagonal-lite and command-query separation are checked by code on every edit, so you never trade them for speed. Reviews, councils and the test suite wait for the `harden` skill.

## Before the first sprint
- `docs/spec.md` and `docs/plan.md` exist (the `idea-pipeline` or `pm` skill writes them).
- `bun install` has run (it also turns on the pre-commit hook).
- Nothing else. No GitHub remote is needed to build.

## Start rule
Never start a sprint until the human says to. Planning and docs are fine anytime. After each sprint, show the result and wait, unless they said to run the whole roadmap unattended.

## Loop
For each sprint in `docs/plan.md`, top to bottom, skipping `done`:
1. **Scope:** items with given/when/then criteria in `plan.md`, delight pass, mark `doing`.
2. **Contracts:** ports, queries, schema + migration, command stubs, wiring stubs. `bun run typecheck && bun run arch`. Commit.
3. **Build:** on `main`. UI loads the design skills first. Only write specs for tricky rules in `model.ts`. A sprint with parts that don't share files can fan out to `builder` agents (Agent tool, `isolation: "worktree"`); see `orchestration.md`.
4. **Show:** `bun run check`, run the app and walk every criterion at phone and desktop size, commit, mark `done`, tell the human the URL and what to click.

## Deciding on your own
- Pick the option that best fits `docs/spec.md` and the skills. Log it in `decisions.md`. Keep going.
- Spec silent? Prefer the simpler option that keeps changes easy later.
- Existing code in `src/` is the reference. It follows the architecture rules; so does everything you add.
- An architecture error is fixed in the code. Never edit `scripts/arch.mjs`, the hooks or the ESLint rules to get past one.

## GitHub
Not part of building. No issues, no pull requests. Offer a private-repo backup push after the first sprint, and `git push` at the end of later sprints when commits are waiting.

## Stop and ask only when
It needs a login, secret, account or money · an action is destructive to remote data · the spec contradicts itself in a way that's costly to reverse · an architecture rule can't be met.

## Resuming
State lives in files, not memory: `plan.md` statuses, `decisions.md`, `git log`. Read them and continue from the first item that isn't `done`.
