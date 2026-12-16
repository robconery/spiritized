// Shared helpers for the Claude Code hooks. Deterministic only: no model calls, no dependencies.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export const sh = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
  return { code: r.status ?? 1, out: (r.stdout ?? "") + (r.stderr ?? ""), stdout: r.stdout ?? "" };
};
export const git = (cwd, ...args) => sh("git", args, { cwd }).stdout.trim();
export const readStdin = () => { try { return JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { return {}; } };
export const block = (msg) => { process.stderr.write(msg.trim() + "\n"); process.exit(2); };

export const repoRoot = (cwd = process.cwd()) => git(cwd, "rev-parse", "--show-toplevel") || cwd;
// A path with symlinks resolved, even if the file doesn't exist yet (git reports real paths).
const realish = (p) => {
  let dir = p, rest = "";
  while (!existsSync(dir) && dir !== path.dirname(dir)) { rest = path.join(path.basename(dir), rest); dir = path.dirname(dir); }
  try { return path.join(realpathSync(dir), rest); } catch { return p; }
};
/** { root, file }: the repo a file belongs to and its path inside it, or null outside any repo. */
export function inRepo(cwd, target) {
  const abs = realish(path.resolve(cwd, target));
  let dir = path.dirname(abs);
  while (!existsSync(dir) && dir !== path.dirname(dir)) dir = path.dirname(dir);
  const root = git(dir, "rev-parse", "--show-toplevel");
  return root ? { root, file: path.relative(realish(root), abs).split(path.sep).join("/") } : null;
}

// UI design skills a session must load before it edits a UI file (.tsx, .jsx, .css).
// Only skills that are actually installed are enforced: in the project (.claude/skills/<name>)
// or for the user (~/.claude/skills/<name>). Edit this list to match the design skills you use;
// an empty list turns the check off.
export const UI_SKILLS = ["interface-design", "design-taste-frontend"];
export const installedSkills = (root, names) =>
  names.filter((s) => [path.join(root, ".claude", "skills", s), path.join(os.homedir(), ".claude", "skills", s)]
    .some((d) => existsSync(path.join(d, "SKILL.md"))));

// Skills this session (or this subagent) loaded, read from its transcript. A subagent has its
// own transcript next to the main one; skills the main session loaded don't count for it.
export function loadedSkills(input) {
  const main = input.transcript_path;
  const file = input.agent_id && main ? path.join(main.replace(/\.jsonl$/, ""), "subagents", `agent-${input.agent_id}.jsonl`) : main;
  const found = new Set();
  if (!file || !existsSync(file)) return found;
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/"name":"Skill","input":\{"skill":"([^"]+)"/g)) found.add(m[1].split(":").pop());
  for (const m of text.matchAll(/<command-name>\/?([\w:-]+)<\/command-name>/g)) found.add(m[1].split(":").pop());
  return found;
}

// The architecture check (scripts/arch.mjs): layers and command-query separation.
// Skips quietly when the project has no check or nothing is installed yet.
export function arch(cwd, files = []) {
  const root = repoRoot(cwd);
  if (!existsSync(path.join(root, "scripts", "arch.mjs")) || !existsSync(path.join(root, "node_modules", "typescript"))) return { code: 0, out: "" };
  return sh("node", ["scripts/arch.mjs", ...files], { cwd: root });
}
