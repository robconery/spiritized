/**
 * The import plan: every row of a file is ready to post, in conflict with something, or unmatched.
 * Nothing here writes. A person reads the plan, fixes or skips rows, and posts what is ready.
 */
import { type BarrelState, type LedgerEvent, type NewEvent, bottleProofGallons, bottleWineGallons, casesHolder, holderContents, proofGallons, round1, round2 } from "../../ledger/model";
import type { Barrel, Sku, Vessel } from "../../plant/model";
import { type Field, type FileKind, type Mapping, type Table, readDate, readNumber } from "./table";

export type RowState = "ready" | "conflict" | "unmatched" | "skipped";

/** What a person changed on one row: new values for fields, or leave the row out. */
export type RowFix = { skip?: boolean; values?: Partial<Record<Field, string>> };
export type Fixes = Record<string, RowFix>;

export type PlanRow = {
  /** Row number in the file, counting from 1 under the headings. */
  n: number;
  state: RowState;
  title: string;
  detail: string;
  reasons: string[];
  /** The row's values after fixes, for the form that edits them. */
  values: Partial<Record<Field, string>>;
  barrel: Barrel | null;
  events: NewEvent[];
  /** What kind of entry a transaction became. */
  type: TransactionType | null;
};

/** What a transaction in the old system is here. */
export const TRANSACTION_TYPES = {
  distilled: "Still run",
  barrel_filled: "Barrel filled",
  barrel_dumped: "Barrel dumped",
  to_processing: "Moved from production to processing",
  bottled: "Bottled",
  removed_taxpaid: "Removed taxpaid (sold or moved to the tasting room)",
  loss: "Loss",
  gain: "Gain",
  ignore: "Leave out: not a TTB movement",
} as const;
export type TransactionType = keyof typeof TRANSACTION_TYPES;

/** The likely type for the old system's own word. Null when nothing fits, so a person picks. */
export function guessType(word: string): TransactionType | null {
  const w = word.toLowerCase();
  if (/dump|empt(y|ied)|harvest/.test(w)) return "barrel_dumped";
  if (/barrel.*(fill|entry)|fill.*barrel|barrel(ing|ed)|entered.*(wood|storage)|to storage/.test(w)) return "barrel_filled";
  if (/distil|still run|stripping|spirit run|production gauge|produced/.test(w)) return "distilled";
  if (/bottl|packag/.test(w)) return "bottled";
  if (/tax.?paid|tax.?determined|sale|sold|ship|invoice|tasting|retail|withdraw/.test(w)) return "removed_taxpaid";
  if (/loss|spill|evapor|angel|shrink|breakage|shortage/.test(w)) return "loss";
  if (/gain|overage/.test(w)) return "gain";
  if (/processing/.test(w)) return "to_processing";
  if (/reading|gravity|mash|ferment|purchase|receiv|adjust.*cost|count$/.test(w)) return "ignore";
  return null;
}

export type FileToPlan = {
  id: string;
  kind: FileKind;
  table: Table;
  mapping: Mapping;
  /** The old system's words for what happened, matched to ours. */
  types: Record<string, TransactionType>;
  fixes: Fixes;
};

export type PlanContext = {
  orgId: string;
  facilityId: string;
  /** Opening balances are dated the first moment of this month. */
  month: string;
  vessels: Vessel[];
  skus: Sku[];
  barrels: BarrelState[];
  events: LedgerEvent[];
};

const same = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, "") === b.toLowerCase().replace(/[^a-z0-9]/g, "");
const fmt = (n: number) => n.toFixed(2);

type Quantity = { wineGallons: number; proof: number; proofGallons: number };

/** Two of wine gallons, proof and proof gallons give the third; all three have to agree. Returns what is wrong as text. */
export function quantityOf(wg: number | null, proof: number | null, pg: number | null): Quantity | string {
  if ([wg, proof, pg].some((x) => x !== null && (Number.isNaN(x) || x < 0))) return "One of the amounts isn't a number.";
  if (proof !== null && proof > 200) return `${proof} proof is over 200.`;
  if (wg !== null && proof !== null) {
    const worked = proofGallons(wg, proof);
    if (pg !== null && Math.abs(worked - pg) > Math.max(0.15, pg * 0.005)) return `${wg} wine gallons at ${proof} proof is ${fmt(worked)} proof gallons, but the file says ${fmt(pg)}.`;
    // The file's own proof gallons win: they are what was reported.
    return { wineGallons: round2(wg), proof, proofGallons: pg === null ? worked : round2(pg) };
  }
  if (wg && pg !== null) {
    const p = round1((pg / wg) * 100);
    return p > 200 ? `${fmt(pg)} proof gallons can't fit in ${wg} wine gallons.` : { wineGallons: round2(wg), proof: p, proofGallons: round2(pg) };
  }
  if (proof && pg !== null) return { wineGallons: round2((pg / proof) * 100), proof, proofGallons: round2(pg) };
  return "It needs two of these: wine gallons, proof, proof gallons.";
}

const blankEvent = (id: string, facilityId: string, at: Date): Omit<NewEvent, "type"> => ({
  id, facilityId, happenedAt: at, fromAccount: null, toAccount: null, fromHolder: null, toHolder: null, wineGallons: 0, proof: 0, proofGallons: 0,
  batchId: null, skuId: null, units: 0, note: null, data: null, reverses: null,
});

type Reader = { text: (f: Field) => string; num: (f: Field) => number | null; date: (f: Field) => Date | null };

/** Plans a whole file. */
export function planFile(file: FileToPlan, ctx: PlanContext): PlanRow[] {
  const rows = file.table.rows.map((cells, i): PlanRow => {
    const n = i + 1;
    const fix = file.fixes[String(n)];
    const values: Partial<Record<Field, string>> = {};
    for (const [f, col] of Object.entries(file.mapping) as [Field, number][]) values[f] = cells[col] ?? "";
    Object.assign(values, fix?.values ?? {});
    const row: PlanRow = { n, state: "ready", title: `Row ${n}`, detail: "", reasons: [], values, barrel: null, events: [], type: null };
    if (fix?.skip) return { ...row, state: "skipped", reasons: ["Left out by you."], title: cells.filter(Boolean).slice(0, 3).join(" · ") || row.title };
    if (/^(grand |sub)?\s*totals?\b/i.test(cells.find((c) => c) ?? "")) return { ...row, state: "skipped", reasons: ["A total line, not a record."], title: "Total" };
    const read: Reader = { text: (f) => (values[f] ?? "").trim(), num: (f) => readNumber(values[f]), date: (f) => readDate(values[f]) };
    if (file.kind === "barrels") planBarrel(row, read, file, ctx);
    else if (file.kind === "stock") planStock(row, read, file, ctx);
    else planTransaction(row, read, file, ctx);
    return row;
  });
  if (file.kind === "barrels") refuseTwins(rows, (r) => r.values.number ?? "", (v) => `Barrel ${v} is in the file more than once.`);
  if (file.kind === "stock") refuseTwins(rows, (r) => r.events[0]?.toHolder ?? "", () => "This tank or product is in the file more than once.");
  return rows;
}

function refuseTwins(rows: PlanRow[], keyOf: (r: PlanRow) => string, say: (value: string) => string) {
  const seen = new Map<string, PlanRow[]>();
  for (const r of rows.filter((x) => x.state !== "skipped")) {
    const k = keyOf(r).trim().toLowerCase();
    if (k) seen.set(k, [...(seen.get(k) ?? []), r]);
  }
  for (const twins of seen.values()) if (twins.length > 1) for (const r of twins) stop(r, "conflict", say(keyOf(r)));
}

function stop(row: PlanRow, state: "conflict" | "unmatched", reason: string) {
  // A conflict needs a decision, so it outranks a missing value.
  row.state = row.state === "conflict" ? "conflict" : state;
  row.reasons.push(reason);
  row.events = [];
  row.barrel = null;
}

/** The start of the first of the month, by the clock in Hawaii: early morning on the same day in every US time zone. */
const openingAt = (month: string) => new Date(`${month}-01T10:00:00.000Z`);

function planBarrel(row: PlanRow, read: Reader, file: FileToPlan, ctx: PlanContext) {
  const number = read.text("number").toUpperCase();
  row.title = number ? `Barrel ${number}` : `Row ${row.n}`;
  if (!number) return stop(row, "unmatched", "No barrel number.");
  const existing = ctx.barrels.find((b) => same(b.number, number));
  if (existing?.status === "aging") stop(row, "conflict", `Barrel ${existing.number} already holds ${fmt(existing.proofGallons)} PG in Proofline.`);

  const entry = quantityOf(read.num("entryWineGallons"), read.num("entryProof"), read.num("entryProofGallons"));
  const hasNow = ["wineGallons", "proofGallons"].some((f) => read.text(f as Field) !== "");
  const now = hasNow ? quantityOf(read.num("wineGallons"), read.num("proof") ?? (read.num("proofGallons") === null ? read.num("entryProof") : null), read.num("proofGallons")) : entry;
  const empty = read.num("wineGallons") === 0 || read.num("proofGallons") === 0;
  const size = read.num("sizeGal") || 53;
  if (Number.isNaN(size) || size > 200) return stop(row, "unmatched", "The barrel size isn't a number of gallons.");
  const spirit = read.text("spirit");
  const filled = read.date("filledOn");
  if (!empty) {
    if (typeof now === "string") stop(row, /but the file says|can't fit/.test(now) ? "conflict" : "unmatched", now);
    else if (now.wineGallons > size * 1.05) stop(row, "conflict", `${now.wineGallons} gallons won't fit in a ${size} gallon barrel.`);
    if (!spirit) stop(row, "unmatched", "No spirit. TTB reports it by kind.");
    if (!filled) stop(row, "unmatched", read.text("filledOn") ? `Can't read the fill date "${read.text("filledOn")}".` : "No fill date, so its age can't be worked out.");
    else if (filled >= openingAt(ctx.month)) stop(row, "conflict", `It was filled on ${filled.toISOString().slice(0, 10)}, after the date these balances are for.`);
  }
  if (row.state !== "ready") return;
  const id = existing?.id ?? `b_${file.id}_${row.n}`;
  if (!existing)
    row.barrel = { id, orgId: ctx.orgId, facilityId: ctx.facilityId, number, sizeGal: size, cooperage: read.text("cooperage") || null, charLevel: read.text("charLevel") || null, rack: read.text("rack") || null };
  if (empty || typeof now === "string") {
    row.detail = "Empty barrel";
    return;
  }
  row.detail = `${spirit}, ${fmt(now.wineGallons)} WG at ${now.proof} = ${fmt(now.proofGallons)} PG, filled ${filled?.toISOString().slice(0, 10)}`;
  const first = typeof entry === "string" ? now : entry;
  row.events = [
    {
      ...blankEvent(`imp_${file.id}_${row.n}`, ctx.facilityId, openingAt(ctx.month)),
      type: "opening",
      fromAccount: "outside",
      toAccount: "storage",
      toHolder: id,
      ...now,
      data: { spirit, filledAt: filled?.toISOString(), entryProof: first.proof, entryProofGallons: first.proofGallons, importId: file.id, row: row.n },
    },
  ];
}

/** A tank by name; the name may carry extra words ("Proofing tank 1 (PT-1)"). */
const vesselNamed = (name: string, vessels: Vessel[]) => vessels.find((v) => same(v.name, name)) ?? null;
const skuNamed = (name: string, skus: Sku[]) => skus.find((s) => same(s.code, name)) ?? skus.find((s) => same(s.name, name)) ?? null;

function unitsOf(read: Reader): number | string {
  const units = read.num("units");
  const cases = read.num("cases");
  const per = read.num("unitsPerCase");
  if ([units, cases, per].some((x) => Number.isNaN(x))) return "The bottle count isn't a number.";
  if (cases !== null && per !== null) return Math.round(cases * per + (units ?? 0));
  if (units !== null) return Math.round(units);
  return cases !== null ? "It has cases but no bottles per case." : "No bottle count.";
}

function planStock(row: PlanRow, read: Reader, file: FileToPlan, ctx: PlanContext) {
  const product = read.text("product");
  const tank = read.text("tank");
  const counted = ["units", "cases"].some((f) => read.text(f as Field) !== "");
  const base = { ...blankEvent(`imp_${file.id}_${row.n}`, ctx.facilityId, openingAt(ctx.month)), type: "opening" as const, fromAccount: "outside" as const };
  const held = holderContents(ctx.events);
  if (product && counted) {
    row.title = product;
    const sku = skuNamed(product, ctx.skus);
    if (!sku) return stop(row, "unmatched", `No product called "${product}". Add it in Setup, or type the code of one you have.`);
    const units = unitsOf(read);
    if (typeof units === "string") return stop(row, "unmatched", units);
    if (units < 0) return stop(row, "conflict", "The bottle count is below zero.");
    const holder = casesHolder(ctx.facilityId, sku.id);
    if ((held.get(holder)?.proofGallons ?? 0) > 0.05) return stop(row, "conflict", `Proofline already has bottles of ${sku.name} in bond here.`);
    row.title = sku.name;
    row.detail = `${units} bottles, ${fmt(bottleProofGallons(sku.sizeMl, sku.proof, units))} PG`;
    if (units > 0)
      row.events = [
        {
          ...base,
          toAccount: "processing",
          toHolder: holder,
          skuId: sku.id,
          units,
          wineGallons: round2(bottleWineGallons(sku.sizeMl, units)),
          proof: sku.proof,
          proofGallons: bottleProofGallons(sku.sizeMl, sku.proof, units),
          data: { spirit: read.text("spirit") || sku.name, importId: file.id, row: row.n },
        },
      ];
    return;
  }
  row.title = tank || product || row.title;
  if (!tank) return stop(row, "unmatched", product ? "No bottle count for this product." : "No tank and no product.");
  const v = vesselNamed(tank, ctx.vessels);
  if (!v) return stop(row, "unmatched", `No tank called "${tank}". Add it in Setup, or type the name of one you have.`);
  if (v.kind === "fermenter") return stop(row, "conflict", `${v.name} is a fermenter. A mash isn't spirits yet, so it has no opening balance.`);
  if ((held.get(v.id)?.proofGallons ?? 0) > 0.05) return stop(row, "conflict", `${v.name} already holds ${fmt(held.get(v.id)?.proofGallons ?? 0)} PG in Proofline.`);
  const q = quantityOf(read.num("wineGallons"), read.num("proof"), read.num("proofGallons"));
  if (read.num("wineGallons") === 0 || read.num("proofGallons") === 0) {
    row.detail = "Empty tank";
    return;
  }
  if (typeof q === "string") return stop(row, /but the file says|can't fit/.test(q) ? "conflict" : "unmatched", q);
  const spirit = read.text("spirit");
  if (!spirit) return stop(row, "unmatched", "No spirit. TTB reports it by kind.");
  const account = v.kind === "proofing" ? "processing" : "production";
  row.title = v.name;
  row.detail = `${spirit}, ${fmt(q.wineGallons)} WG at ${q.proof} = ${fmt(q.proofGallons)} PG in ${account}`;
  row.events = [{ ...base, toAccount: account, toHolder: v.id, ...q, data: { spirit, importId: file.id, row: row.n } }];
}

const ROUTES: Record<Exclude<TransactionType, "ignore">, Pick<NewEvent, "fromAccount" | "toAccount">> = {
  distilled: { fromAccount: "outside", toAccount: "production" },
  barrel_filled: { fromAccount: "production", toAccount: "storage" },
  barrel_dumped: { fromAccount: "storage", toAccount: "processing" },
  to_processing: { fromAccount: "production", toAccount: "processing" },
  bottled: { fromAccount: "processing", toAccount: "processing" },
  removed_taxpaid: { fromAccount: "processing", toAccount: "taxpaid" },
  loss: { fromAccount: "storage", toAccount: "loss" },
  gain: { fromAccount: "loss", toAccount: "storage" },
};

/**
 * A row of the old system's month, for the replay. Tanks and barrels it names don't have to exist
 * here yet: the replay only needs what moved between accounts, and of what kind.
 */
function planTransaction(row: PlanRow, read: Reader, file: FileToPlan, ctx: PlanContext) {
  const word = read.text("type");
  const at = read.date("date");
  row.title = word || row.title;
  if (!word) return stop(row, "unmatched", "It doesn't say what happened.");
  const type = file.types[word] ?? guessType(word);
  if (!type) return stop(row, "unmatched", `Choose what "${word}" means under "How the file is read".`);
  row.type = type;
  if (type === "ignore") {
    row.state = "skipped";
    row.reasons = ["Not a movement TTB reports."];
    return;
  }
  if (!at) return stop(row, "unmatched", read.text("date") ? `Can't read the date "${read.text("date")}".` : "No date.");
  if (at.toISOString().slice(0, 7) !== ctx.month) {
    row.state = "skipped";
    row.reasons = [`Dated ${at.toISOString().slice(0, 10)}, outside the month.`];
    return;
  }
  const product = read.text("product");
  const sku = product ? skuNamed(product, ctx.skus) : null;
  let q = quantityOf(read.num("wineGallons"), read.num("proof"), read.num("proofGallons"));
  // A sale or a bottling often carries bottles instead of gallons.
  let units = 0;
  const bottles = unitsOf(read);
  if (typeof bottles === "number") units = bottles;
  if (typeof q === "string" && sku && units > 0) q = { wineGallons: round2(bottleWineGallons(sku.sizeMl, units)), proof: sku.proof, proofGallons: bottleProofGallons(sku.sizeMl, sku.proof, units) };
  // A dump often names the barrel and nothing else: all of it went.
  const whole = type === "barrel_dumped" && ["wineGallons", "proof", "proofGallons"].every((f) => !read.text(f as Field)) ? ctx.barrels.find((b) => same(b.number, read.text("number"))) : undefined;
  if (typeof q === "string" && whole && whole.proofGallons > 0) q = { wineGallons: whole.wineGallons, proof: whole.proof, proofGallons: whole.proofGallons };
  if (typeof q === "string") return stop(row, /but the file says|can't fit/.test(q) ? "conflict" : "unmatched", product && !sku && units > 0 ? `No product called "${product}". Add it in Setup so its bottles can be turned into gallons.` : q);

  const barrelNo = read.text("number").toUpperCase();
  const name = (s: string) => {
    if (!s) return null;
    const v = vesselNamed(s, ctx.vessels);
    if (v) return v.id;
    const b = ctx.barrels.find((x) => same(x.number, s));
    return b ? b.id : `old:${s.toLowerCase()}`;
  };
  const barrel = barrelNo ? name(barrelNo) : null;
  const cases = casesHolder(ctx.facilityId, sku?.id ?? (product.toLowerCase() || "old"));
  const route = { ...ROUTES[type] };
  const from = name(read.text("from"));
  const to = name(read.text("to"));
  let fromHolder: string | null = from;
  let toHolder: string | null = to;
  if (type === "barrel_filled") toHolder = barrel ?? to;
  if (type === "barrel_dumped") fromHolder = barrel ?? from;
  if (type === "distilled") fromHolder = null;
  if (type === "bottled") toHolder = cases;
  if (type === "removed_taxpaid") {
    fromHolder = cases;
    toHolder = null;
  }
  if (type === "loss" || type === "gain") {
    const holder = barrel ?? from ?? to;
    const v = ctx.vessels.find((x) => x.id === holder);
    const account = product ? "processing" : v ? (v.kind === "proofing" ? "processing" : "production") : "storage";
    if (type === "loss") Object.assign(route, { fromAccount: account });
    else Object.assign(route, { toAccount: account });
    fromHolder = type === "loss" ? (product ? cases : holder) : null;
    toHolder = type === "gain" ? (product ? cases : holder) : null;
  }
  const spirit = read.text("spirit") || undefined;
  row.title = `${TRANSACTION_TYPES[type].replace(/ \(.*/, "")}${barrelNo ? `, barrel ${barrelNo}` : product ? `, ${product}` : ""}`;
  row.detail = `${at.toISOString().slice(0, 10)}, ${fmt(q.proofGallons)} PG`;
  row.events = [
    {
      ...blankEvent(`imp_${file.id}_${row.n}`, ctx.facilityId, at),
      type,
      ...route,
      fromHolder,
      toHolder,
      ...q,
      skuId: sku?.id ?? null,
      units,
      note: read.text("note") || null,
      data: { ...(spirit ? { spirit } : {}), importId: file.id, row: row.n },
    },
  ];
}

export type PlanCounts = Record<RowState, number>;
export function countPlan(rows: PlanRow[]): PlanCounts {
  const c: PlanCounts = { ready: 0, conflict: 0, unmatched: 0, skipped: 0 };
  for (const r of rows) c[r.state]++;
  return c;
}
