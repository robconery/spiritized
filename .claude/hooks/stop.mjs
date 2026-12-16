#!/usr/bin/env node
// Stop and SubagentStop: a turn ends only when the whole project still follows the
// architecture (bun run arch, under a second). After 3 blocked stops in a row it lets go,
// so a session can never get stuck; the pre-commit hook and CI still hold the line.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { readStdin, arch, block } from "./lib.mjs";

const MAX_BLOCKS = 3;
const input = readStdin();
const counter = path.join(os.tmpdir(), `arch-stop-${input.session_id ?? "x"}-${input.agent_id ?? "main"}`);
const blocks = existsSync(counter) ? Number(readFileSync(counter, "utf8")) || 0 : 0;

const r = arch(input.cwd || process.cwd());
if (r.code === 0 || blocks >= MAX_BLOCKS) {
  writeFileSync(counter, "0");
  process.exit(0);
}
writeFileSync(counter, String(blocks + 1));
block(`🏛️ The architecture check fails (try ${blocks + 1}/${MAX_BLOCKS}). Fix the code before you finish; never bend the rule:\n\n${r.out.trim().split("\n").slice(-40).join("\n")}`);
