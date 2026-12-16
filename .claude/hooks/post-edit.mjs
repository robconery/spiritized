#!/usr/bin/env node
// PostToolUse(Edit|Write|MultiEdit): the architecture check, on the file that just changed.
// Hexagonal-lite and command-query separation are enforced while the code is written,
// not found in a review later. A broken rule comes straight back with what to do instead.
import { readStdin, inRepo, arch, block } from "./lib.mjs";

const input = readStdin();
const target = input.tool_input?.file_path;
const at = target && inRepo(input.cwd || process.cwd(), target);
if (!at || !/^src\/.+\.tsx?$/.test(at.file)) process.exit(0);

const r = arch(at.root, [at.file]);
if (r.code !== 0) block(`🏛️ ${at.file} breaks an architecture rule. Fix it now (load the \`architecture\` skill if you haven't):\n\n${r.out.trim()}`);
process.exit(0);
