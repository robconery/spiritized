#!/usr/bin/env node
// PreToolUse(Edit|Write|MultiEdit): UI files need the design skills loaded first.
// This is what keeps screens from being built on defaults. The list is UI_SKILLS in lib.mjs.
import { readStdin, inRepo, UI_SKILLS, installedSkills, loadedSkills, block } from "./lib.mjs";

const input = readStdin();
const target = input.tool_input?.file_path;
const at = target && inRepo(input.cwd || process.cwd(), target);
if (!at || !/\.(tsx|jsx|css)$/.test(at.file) || /\.(test|spec)\./.test(at.file)) process.exit(0);

const have = loadedSkills(input);
const missing = installedSkills(at.root, UI_SKILLS).filter((s) => !have.has(s));
if (missing.length) block(`⛔ ${at.file} is UI. Load ${missing.map((s) => `\`${s}\``).join(" + ")} with the Skill tool first, then retry.`);
process.exit(0);
