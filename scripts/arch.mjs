#!/usr/bin/env node
// The architecture check: hexagonal-lite layers and command-query separation, as code.
//
//   bun run arch                 check everything under src/
//   bun run arch src/a.ts ...    check everything, report only these files
//
// It reads the source with the TypeScript parser (no type-check, so it takes well under
// a second) and exits 1 with one line per broken rule. Claude Code's hooks run it after
// every edit and before a turn ends, the git hooks run it before a commit and a push,
// and `bun run check` runs it in CI. The rules, with examples: .claude/skills/architecture/SKILL.md
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const only = process.argv.slice(2).filter((a) => !a.startsWith("-")).map((f) => path.relative(root, path.resolve(f)).split(path.sep).join("/"));

const MAX_PORT_METHODS = 3;
const REPOSITORY_NAME = /(Repository|Repo|Dao|DAO)$/;
// Generic data-access verbs. A port method says what the caller wants (`activate`, `forAccount`).
const CRUD_NAMES = new Set(["get", "getById", "getAll", "find", "findById", "findOne", "findAll", "list", "all", "save", "update", "upsert", "insert"]);
const D1_READS = new Set(["select", "selectDistinct", "findFirst", "findMany", "$count"]);
const D1_WRITES = new Set(["insert", "update", "delete", "batch", "transaction", "run"]);
// Packages the pure core may import. Everything else comes in through a port.
const CORE_PACKAGES = /^zod(\/|$)/;
const APP_BANNED_PACKAGES = /^(drizzle-orm|stripe|resend|@cloudflare\/|cloudflare:)/;

const problems = [];
const report = (file, node, rule, message) => {
  const line = node ? node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1 : 1;
  problems.push({ file, line, rule, message });
};

// ---- read the source ------------------------------------------------------------
const walk = (dir) =>
  readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return walk(rel);
    return /\.(ts|tsx|mts)$/.test(e.name) && !e.name.endsWith(".d.ts") ? [rel] : [];
  });

if (!existsSync(path.join(root, "src"))) process.exit(0);
const files = walk("src").map((rel) => ({
  rel,
  sf: ts.createSourceFile(rel, readFileSync(path.join(root, rel), "utf8"), ts.ScriptTarget.Latest, true, rel.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
}));

const isSpec = (rel) => /\.(spec|test)\.tsx?$/.test(rel);
const layerOf = (rel) => {
  if (rel === "src/wiring.ts") return "wiring";
  for (const layer of ["core", "adapters", "db", "billing"]) if (rel.startsWith(`src/${layer}/`)) return layer;
  return "app"; // pages, actions, routes, components: the driving side
};
const exported = (node) => (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) !== 0;
const text = (node) => (node ? node.getText().replace(/\s+/g, " ") : "");
const isPromise = (t) => /^Promise<.+>$/.test(t);
const returnsNothingOrId = (t) => /^Promise<\s*(void|string)\s*>$/.test(t);
const returnsData = (t) => isPromise(t) && !/^Promise<\s*void\s*>$/.test(t);

/** The methods of an interface: `name(...): T` and `name: (...) => T`. */
const methodsOf = (iface) =>
  iface.members.flatMap((m) => {
    if (ts.isMethodSignature(m)) return [{ name: m.name.getText(), returns: text(m.type), node: m }];
    if (ts.isPropertySignature(m) && m.type && ts.isFunctionTypeNode(m.type)) return [{ name: m.name.getText(), returns: text(m.type.type), node: m }];
    return [];
  });

// ---- 1. layers: who may import what ---------------------------------------------
const LAYERS = {
  core: { may: ["core"], why: "core is pure. It imports nothing outside src/core; ask for a port in ports.ts instead" },
  adapters: { may: ["adapters", "core", "db", "billing"], why: "adapters implement core's ports. They never reach into the app or the wiring" },
  db: { may: ["db"], why: "the schema stands alone" },
  billing: { may: ["billing"], why: "plans are plain data" },
  app: { may: ["app", "core", "billing", "wiring"], why: "pages, actions and routes call wire() and use what it returns. They never import an adapter or the database" },
};

function importsOf(sf) {
  const found = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) found.push({ spec: node.moduleSpecifier.text, node });
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0]))
      found.push({ spec: node.arguments[0].text, node });
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

function checkLayers({ rel, sf }) {
  const layer = layerOf(rel);
  if (layer === "wiring") return; // the composition root sees everything
  for (const { spec, node } of importsOf(sf)) {
    const target = spec.startsWith(".") ? path.posix.join(path.posix.dirname(rel), spec) : spec.startsWith("@/") ? `src/${spec.slice(2)}` : null;
    if (target) {
      const to = target === "src/wiring" || target === "src/wiring.ts" ? "wiring" : layerOf(`${target}/`);
      if (!LAYERS[layer].may.includes(to)) report(rel, node, "layers", `${layer} imports ${to} ("${spec}"): ${LAYERS[layer].why}.`);
    } else if (layer === "core") {
      const testOnly = spec === "vitest" && (isSpec(rel) || rel.startsWith("src/core/testing/"));
      if (!CORE_PACKAGES.test(spec) && !testOnly) report(rel, node, "layers", `core imports the package "${spec}": ${LAYERS.core.why}.`);
    } else if (layer === "app") {
      const serverAuth = /^better-auth(\/|$)/.test(spec) && !/^better-auth\/(react|client)(\/|$)/.test(spec);
      if (APP_BANNED_PACKAGES.test(spec) || serverAuth) report(rel, node, "layers", `the app imports "${spec}" directly: that SDK belongs in an adapter, reached through wire().`);
    }
  }
}

// ---- 2. core: one shape per file ------------------------------------------------
/** "commands" | "queries" | "ports" | "model" | "spec" | "free" | null (not allowed). */
function coreKind(rel) {
  const [, , feature, ...rest] = rel.split("/");
  if (feature === "testing") return "free"; // fakes and builders
  if (isSpec(rel)) return "spec";
  if (!rest.length) return null;
  const first = rest[0].replace(/\.ts$/, "");
  return ["commands", "queries", "ports", "model"].includes(first) ? first : null;
}

function onlyTypes(rel, sf, kind) {
  for (const s of sf.statements) {
    if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) continue;
    if (exported(s)) report(rel, s, kind, `${path.posix.basename(rel)} holds interfaces and types only. Rules and helpers go in model.ts; the code that does the work goes in an adapter.`);
  }
}

function checkPorts(rel, sf) {
  onlyTypes(rel, sf, "ports");
  for (const s of sf.statements.filter(ts.isInterfaceDeclaration)) {
    const methods = methodsOf(s);
    if (methods.length > MAX_PORT_METHODS)
      report(rel, s, "ports", `${s.name.text} has ${methods.length} methods. A port has at most ${MAX_PORT_METHODS}: split it by what each caller needs.`);
    for (const m of methods)
      if (CRUD_NAMES.has(m.name)) report(rel, m.node, "ports", `${s.name.text}.${m.name} is a generic data-access name. Name it for what the caller wants (activate, forAccount, add).`);
  }
}

function checkQueries(rel, sf) {
  onlyTypes(rel, sf, "queries");
  for (const s of sf.statements.filter(ts.isInterfaceDeclaration)) {
    const methods = methodsOf(s);
    if (methods.length > MAX_PORT_METHODS) report(rel, s, "queries", `${s.name.text} has ${methods.length} methods. A query interface has at most ${MAX_PORT_METHODS}: split it by screen.`);
    for (const m of methods)
      if (!returnsData(m.returns)) report(rel, m.node, "queries", `${s.name.text}.${m.name} returns ${m.returns || "nothing declared"}. A query returns data: Promise<SomeReadModel>.`);
  }
}

function checkCommands(rel, sf) {
  for (const s of sf.statements) {
    if (!exported(s)) continue;
    if (ts.isFunctionDeclaration(s) || ts.isVariableStatement(s) || ts.isEnumDeclaration(s)) {
      report(rel, s, "commands", "a commands file exports command classes (and their input types) only. Rules, helpers, constants and errors go in model.ts; reads go in queries.ts.");
    } else if (ts.isClassDeclaration(s)) {
      const name = s.name?.text ?? "(class)";
      if (s.heritageClauses?.some((h) => h.token === ts.SyntaxKind.ExtendsKeyword))
        report(rel, s, "commands", `${name} extends another class. Commands don't inherit, and error classes go in model.ts.`);
      const isPublic = (m) => !(ts.getCombinedModifierFlags(m) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) && !ts.isPrivateIdentifier(m.name);
      const methods = s.members.filter((m) => ts.isMethodDeclaration(m) && isPublic(m));
      const execute = methods.find((m) => m.name.getText() === "execute");
      if (!execute || methods.length !== 1) {
        report(rel, s, "commands", `${name} needs exactly one public method, execute(input). It has: ${methods.map((m) => m.name.getText()).join(", ") || "none"}.`);
      } else if (!returnsNothingOrId(text(execute.type))) {
        report(rel, execute, "commands", `${name}.execute returns ${text(execute.type) || "nothing declared"}. A command returns Promise<void>, or Promise<string> for the id or URL of what it made. Refuse with a thrown error from model.ts; read with a query.`);
      }
    }
  }
}

function checkCore({ rel, sf }) {
  const kind = coreKind(rel);
  if (kind === null) {
    report(rel, null, "core-files", "core files are src/core/<feature>/model.ts, ports.ts, commands.ts, queries.ts or *.spec.ts (or a commands/, queries/ or model/ folder when one grows). Fakes go in src/core/testing/.");
  } else if (kind === "commands") checkCommands(rel, sf);
  else if (kind === "queries") checkQueries(rel, sf);
  else if (kind === "ports") checkPorts(rel, sf);
}

// ---- 3. no repositories, anywhere -----------------------------------------------
function checkNames({ rel, sf }) {
  const visit = (node) => {
    if ((ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)) && node.name && REPOSITORY_NAME.test(node.name.text))
      report(rel, node, "no-repositories", `${node.name.text}: no repositories. Write a small port named for what the caller needs, and a query interface for each read.`);
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

// ---- 4. D1 adapters: a class reads or writes, never both ------------------------
const coreInterfaces = new Map();
for (const { rel, sf } of files)
  if (layerOf(rel) === "core") for (const s of sf.statements.filter(ts.isInterfaceDeclaration)) coreInterfaces.set(s.name.text, { rel, methods: methodsOf(s) });

function checkD1({ rel, sf }) {
  if (!rel.startsWith("src/adapters/d1/") || isSpec(rel)) return;
  for (const s of sf.statements.filter(ts.isClassDeclaration)) {
    const name = s.name?.text ?? "(class)";
    const ports = (s.heritageClauses ?? [])
      .filter((h) => h.token === ts.SyntaxKind.ImplementsKeyword)
      .flatMap((h) => h.types.map((t) => t.expression.getText()))
      .filter((n) => coreInterfaces.has(n));
    if (!ports.length) {
      report(rel, s, "d1-cqs", `${name} implements no interface from src/core. Declare the port (ports.ts) or query (queries.ts) first, then \`implements\` it.`);
      continue;
    }
    const reads = [], writes = [];
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const call = node.expression.name.text;
        if (D1_READS.has(call)) reads.push(call);
        if (D1_WRITES.has(call)) writes.push(call);
      }
      ts.forEachChild(node, visit);
    };
    visit(s);
    if (reads.length && writes.length) {
      report(rel, s, "d1-cqs", `${name} reads (${reads[0]}) and writes (${writes[0]}). A D1 class does one or the other: split it into a query or lookup class and a writer class.`);
      continue;
    }
    for (const port of ports)
      for (const m of coreInterfaces.get(port).methods) {
        if (writes.length && !returnsNothingOrId(m.returns))
          report(rel, s, "d1-cqs", `${name} writes, but ${port}.${m.name} returns ${m.returns}. A write returns Promise<void> or Promise<string> (an id). Read what you need through a separate lookup.`);
        if (reads.length && !returnsData(m.returns))
          report(rel, s, "d1-cqs", `${name} reads, but ${port}.${m.name} returns ${m.returns || "nothing"}. A read returns data.`);
      }
  }
}

// ---- run --------------------------------------------------------------------------
for (const file of files) {
  checkLayers(file);
  checkNames(file);
  if (layerOf(file.rel) === "core") checkCore(file);
  checkD1(file);
}

const shown = only.length ? problems.filter((p) => only.includes(p.file)) : problems;
if (!shown.length) {
  if (!only.length) console.log(`arch: ${files.length} files, layers and CQS hold`);
  process.exit(0);
}
for (const p of shown.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) console.error(`${p.file}:${p.line}  [${p.rule}]  ${p.message}`);
console.error(`\narch: ${shown.length} problem${shown.length === 1 ? "" : "s"}. The rules and examples: .claude/skills/architecture/SKILL.md`);
process.exit(1);
