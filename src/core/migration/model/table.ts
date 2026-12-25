/** Reading a spreadsheet someone exported: rows, headings, and what each column most likely is. */
import { InvalidEntry } from "../../ledger/model";

export type Table = { headers: string[]; rows: string[][] };

/** What a file holds: barrels, what is in tanks and bottled stock, or a month of transactions. */
export type FileKind = "barrels" | "stock" | "transactions";
export const FILE_KINDS: Record<FileKind, { name: string; hint: string }> = {
  barrels: { name: "Barrels", hint: "One row per barrel: its number, spirit, fill date, gallons and proof." },
  stock: { name: "Tanks and bottles", hint: "What is in each tank, and bottles on hand by product." },
  transactions: { name: "A month of transactions", hint: "Still runs, fills, dumps, bottling and removals, one row each." },
};

export type Field =
  | "number" | "spirit" | "filledOn" | "wineGallons" | "proof" | "proofGallons" | "entryWineGallons" | "entryProof" | "entryProofGallons"
  | "sizeGal" | "cooperage" | "charLevel" | "rack" | "tank" | "product" | "units" | "cases" | "unitsPerCase" | "date" | "type" | "from" | "to" | "note";

export const FIELDS: Record<Field, string> = {
  number: "Barrel number",
  spirit: "Spirit",
  filledOn: "Fill date",
  wineGallons: "Wine gallons",
  proof: "Proof",
  proofGallons: "Proof gallons",
  entryWineGallons: "Wine gallons at entry",
  entryProof: "Entry proof",
  entryProofGallons: "Proof gallons at entry",
  sizeGal: "Barrel size (gallons)",
  cooperage: "Cooperage",
  charLevel: "Char",
  rack: "Rack or location",
  tank: "Tank",
  product: "Product code or name",
  units: "Bottles",
  cases: "Cases",
  unitsPerCase: "Bottles per case",
  date: "Date",
  type: "What happened",
  from: "From",
  to: "To",
  note: "Note",
};

export const KIND_FIELDS: Record<FileKind, { fields: Field[]; required: Field[] }> = {
  barrels: { fields: ["number", "spirit", "filledOn", "wineGallons", "proof", "proofGallons", "entryWineGallons", "entryProof", "entryProofGallons", "sizeGal", "cooperage", "charLevel", "rack"], required: ["number"] },
  stock: { fields: ["tank", "product", "spirit", "wineGallons", "proof", "proofGallons", "units", "cases", "unitsPerCase"], required: [] },
  transactions: { fields: ["date", "type", "number", "from", "to", "product", "spirit", "wineGallons", "proof", "proofGallons", "units", "cases", "unitsPerCase", "note"], required: ["date", "type"] },
};

/** Which column holds each field: field to column index. */
export type Mapping = Partial<Record<Field, number>>;

/** Headings seen in barrel sheets and distillery exports, most telling first. Compared with spaces and signs removed. */
const NAMES: Record<Field, string[]> = {
  number: ["barrelnumber", "barrelno", "barrelid", "barrel", "barrelname", "serialnumber", "serial", "caskno", "cask", "packageno", "containername", "container"],
  spirit: ["spirit", "spirittype", "typeofspirit", "classtype", "class", "kind", "kindofspirits", "producttype", "liquid", "contents", "beverage", "itemname", "item"],
  filledOn: ["filldate", "filled", "datefilled", "filledon", "entrydate", "dateofentry", "barreldate", "barreledon", "barreled", "agestartdate", "startdate", "dateentered"],
  wineGallons: ["winegallons", "currentwinegallons", "wg", "winegal", "currentwg", "gallons", "volume", "volumegal", "currentvolume", "quantitygallons", "gal"],
  proof: ["proof", "currentproof", "trueproof", "gaugedproof", "proofnow"],
  proofGallons: ["proofgallons", "currentproofgallons", "pg", "currentpg", "proofgal", "pgs"],
  entryWineGallons: ["entrywinegallons", "originalwinegallons", "entrywg", "originalwg", "fillwinegallons", "fillvolume", "originalvolume", "fillwg"],
  entryProof: ["entryproof", "originalproof", "fillproof", "barrelentryproof", "proofatentry"],
  entryProofGallons: ["entryproofgallons", "originalproofgallons", "entrypg", "originalpg", "opg", "fillproofgallons", "fillpg"],
  sizeGal: ["barrelsize", "size", "sizegal", "sizegallons", "capacity", "barrelcapacity"],
  cooperage: ["cooperage", "cooper", "barrelmaker", "coopername", "supplier", "manufacturer"],
  charLevel: ["char", "charlevel", "toast", "chartoast"],
  rack: ["rack", "location", "racklocation", "position", "warehouselocation", "rickhouse", "warehouse", "bin", "row"],
  tank: ["tank", "tankname", "vessel", "vesselname", "container", "containername", "location"],
  product: ["sku", "productcode", "itemcode", "code", "product", "productname", "finishedgood", "itemname", "item", "name"],
  units: ["bottles", "units", "bottlesonhand", "unitsonhand", "bottlecount", "onhand", "quantity", "qty"],
  cases: ["cases", "casesonhand", "casecount"],
  unitsPerCase: ["bottlespercase", "unitspercase", "casesize", "pack", "packsize"],
  date: ["date", "transactiondate", "happenedon", "eventdate", "postdate", "completeddate", "day"],
  type: ["type", "transactiontype", "transaction", "action", "event", "activity", "operation", "reason", "eventtype"],
  from: ["from", "fromvessel", "fromlocation", "source", "fromtank", "fromcontainer", "origin"],
  to: ["to", "tovessel", "tolocation", "destination", "totank", "tocontainer", "into"],
  note: ["note", "notes", "comment", "comments", "memo", "description"],
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Splits CSV, tab or semicolon separated text, with quotes and line breaks inside quotes. */
export function parseDelimited(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLines = clean.slice(0, 4000);
  const count = (d: string) => firstLines.split(d).length;
  const sep = ["\t", ";", ","].reduce((best, d) => (count(d) > count(best) ? d : best), ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (c === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows;
}

export const MAX_ROWS = 2000;

const known = new Set(Object.values(NAMES).flat());

/** Finds the heading row (exports often start with a title and a date) and keeps the rows under it. */
export function toTable(raw: string[][]): Table {
  const rows = raw.filter((r) => r.some((c) => c !== ""));
  if (rows.length < 2) throw new InvalidEntry("The file needs a row of headings and at least one row under it.");
  const score = (r: string[]) => r.filter((c) => known.has(squash(c))).length * 10 + r.filter((c) => c && !/^[\d.,$%/-]+$/.test(c)).length;
  let at = 0;
  rows.slice(0, 15).forEach((r, n) => {
    if (score(r) > score(rows[at])) at = n;
  });
  const headers = rows[at].map((h, n) => h || `Column ${n + 1}`);
  const body = rows.slice(at + 1).map((r) => headers.map((_, n) => r[n] ?? ""));
  if (!body.length) throw new InvalidEntry("There are no rows under the headings.");
  if (body.length > MAX_ROWS) throw new InvalidEntry(`That file has ${body.length} rows. Split it into files of ${MAX_ROWS} rows or fewer.`);
  return { headers, rows: body };
}

/** The most likely column for each field of a kind. A column is used once. */
export function guessMapping(kind: FileKind, headers: string[]): Mapping {
  const squashed = headers.map(squash);
  const out: Mapping = {};
  const used = new Set<number>();
  const take = (f: Field, n: number) => {
    out[f] = n;
    used.add(n);
  };
  // Exact names first, in each field's own order, then headings that contain a longer name ("Barrel # (serial)").
  for (const f of KIND_FIELDS[kind].fields) {
    for (const name of NAMES[f]) {
      const n = squashed.findIndex((h, i) => h === name && !used.has(i));
      if (n >= 0) {
        take(f, n);
        break;
      }
    }
  }
  for (const f of KIND_FIELDS[kind].fields) {
    if (out[f] !== undefined) continue;
    for (const name of NAMES[f].filter((x) => x.length >= 6)) {
      const n = squashed.findIndex((h, i) => h.includes(name) && !used.has(i));
      if (n >= 0) {
        take(f, n);
        break;
      }
    }
  }
  return out;
}

/** What kind of file this looks like, from its headings. */
export function guessKind(headers: string[]): FileKind {
  const h = new Set(headers.map(squash));
  const any = (names: string[]) => names.some((n) => h.has(n));
  if (any(NAMES.type.filter((n) => n !== "type")) || (h.has("type") && any(NAMES.date))) return "transactions";
  if (any(["barrelnumber", "barrelno", "barrelid", "barrel", "serialnumber", "cask", "caskno"]) || any(NAMES.filledOn)) return "barrels";
  return "stock";
}

/** "1,053.5 gal" is 1053.5. Blank is null; words are NaN. */
export function readNumber(raw: string | undefined): number | null {
  const s = (raw ?? "").trim();
  if (!s || s === "-" || /^n\/?a$/i.test(s)) return null;
  const m = /^\$?\s*(-?[\d,]*\.?\d+)\s*(?:[a-z%°#."']*\s*)*$/i.exec(s);
  return m ? Number(m[1].replace(/,/g, "")) : NaN;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** A date as people and Excel write them, US order: 2024-03-09, 3/9/24, Mar 9, 2024, or an Excel day number. */
export function readDate(raw: string | undefined): Date | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const make = (y: number, m: number, d: number) => {
    const year = y < 100 ? 2000 + y : y;
    const at = new Date(Date.UTC(year, m - 1, d, 12));
    return at.getUTCMonth() === m - 1 && at.getUTCDate() === d && year >= 1980 && year <= 2100 ? at : null;
  };
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return make(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:\s|$)/.exec(s);
  if (m) return make(Number(m[3]), Number(m[1]), Number(m[2]));
  m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})/i.exec(s);
  if (m) return make(Number(m[3]), MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2]));
  m = /^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s-](\d{2,4})/i.exec(s);
  if (m) return make(Number(m[3]), MONTHS.indexOf(m[2].toLowerCase()) + 1, Number(m[1]));
  // Excel keeps a date as days since December 30, 1899.
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const at = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86_400_000 + 43_200_000);
    return at.getUTCFullYear() >= 1980 && at.getUTCFullYear() <= 2100 ? at : null;
  }
  return null;
}
