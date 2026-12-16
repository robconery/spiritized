#!/usr/bin/env node
// SessionStart: one or two lines on how this project works and what it needs next.
import { existsSync } from "node:fs";
import path from "node:path";
import { readStdin, git } from "./lib.mjs";

const input = readStdin();
const cwd = input.cwd || process.cwd();
const br = git(cwd, "branch", "--show-current");
const out = [];

const hasSpec = existsSync(path.join(cwd, "docs", "spec.md"));
if (!hasSpec)
  out.push("💡 New project: no docs/spec.md yet. Before anything else, load the idea-pipeline skill and offer to run it: it interviews the user about their idea and writes the spec and plan.");
out.push("🏗️ Build fast on main: no issues, no pull requests, no review rounds. The architecture check (`bun run arch`) runs after every edit and before a turn ends. The full review waits for the `harden` skill.");

// GitHub is a backup and a place to deploy from, nothing more. Nudge when work sits only on this machine.
const origin = git(cwd, "remote", "get-url", "origin");
if (hasSpec && !origin)
  out.push("☁️ This project has no GitHub remote, so the work lives only on this machine. At a natural pause, offer once to back it up: `gh repo create <name> --private --source . --push`. Just a push: no issues, no pull requests.");
else if (origin && br) {
  const ahead = Number(git(cwd, "rev-list", "--count", `origin/${br}..HEAD`)) || 0;
  if (ahead >= 5) out.push(`☁️ ${ahead} commits on \`${br}\` are not pushed. At a natural pause, offer to \`git push\`.`);
}
console.log(out.join("\n"));
