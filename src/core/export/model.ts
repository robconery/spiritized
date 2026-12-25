/** The full export: everything a company put in, as spreadsheets and as one JSON file (D-044). */
import type { Period } from "../close/model";
import { closedReports } from "../close/model";
import { ACCOUNT_LABELS, type LedgerEvent, barrelStates, caseGoods, contentsProof, holderContents, label, monthOf, nextMonth } from "../ledger/model";
import type { Plant } from "../plant/queries";
import { monthReports } from "../reports/model";

/** A stored record as it is, whatever its kind. */
export type RawRow = Record<string, unknown>;
/** Every stored record of one company, by kind. */
export type RawRecords = Record<string, RawRow[]>;
export type ExportFile = { name: string; text: string };

/** A cell for a spreadsheet. Text that a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  const s = v instanceof Date ? v.toISOString() : typeof v === "string" ? v : JSON.stringify(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const csv = (headers: string[], rows: unknown[][]): string => [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

/** Any kind of record as a sheet: one column per field, in the order the fields first appear. */
function sheet(rows: RawRow[]): string {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => k !== "orgId");
  return csv(keys, rows.map((r) => keys.map((k) => r[k])));
}

export type ExportInput = { company: string; now: Date; records: RawRecords; events: LedgerEvent[]; plant: Plant; periods: Period[]; names: Map<string, string> };

/** Builds every file. Worked-out sheets first, then the records exactly as stored. */
export function exportFiles(i: ExportInput): ExportFile[] {
  const { events, plant, names } = i;
  const facility = new Map(plant.facilities.map((f) => [f.id, f.name]));
  const sku = new Map(plant.skus.map((s) => [s.id, s.code]));
  const batch = new Map(plant.batches.map((b) => [b.id, b.code]));
  const nameOf = (id: string | null) => (id ? (names.get(id) ?? id) : "");
  const account = (a: LedgerEvent["fromAccount"]) => (a ? ACCOUNT_LABELS[a] : "");
  const files: ExportFile[] = [];

  files.push({
    name: "ledger.csv",
    text: csv(
      ["Entry id", "Happened at", "What", "Facility", "From account", "From", "To account", "To", "Wine gallons", "Proof", "Proof gallons", "Bottles", "Product", "Batch", "Note", "Recorded by", "Recorded at", "Reverses entry", "Details"],
      [...events]
        .sort((a, b) => a.happenedAt.getTime() - b.happenedAt.getTime() || a.recordedAt.getTime() - b.recordedAt.getTime())
        .map((e) => [e.id, e.happenedAt, label(e.type), facility.get(e.facilityId), account(e.fromAccount), nameOf(e.fromHolder), account(e.toAccount), nameOf(e.toHolder), e.wineGallons, e.proof, e.proofGallons, e.units, e.skuId && sku.get(e.skuId), e.batchId && batch.get(e.batchId), e.note, e.recordedBy, e.recordedAt, e.reverses, e.data]),
    ),
  });

  files.push({
    name: "barrels.csv",
    text: csv(
      ["Barrel", "Facility", "State", "Spirit", "Filled on", "Age in days", "Wine gallons", "Proof", "Proof gallons", "Entry proof", "Proof gallons at entry", "Size (gallons)", "Cooperage", "Char", "Rack"],
      barrelStates(plant.barrels, events, i.now).map((b) => [b.number, facility.get(b.facilityId), b.status, b.spirit, b.filledAt?.toISOString().slice(0, 10), b.ageDays, b.wineGallons, b.proof, b.proofGallons, b.entryProof, b.entryProofGallons, b.sizeGal, b.cooperage, b.charLevel, b.rack]),
    ),
  });

  const held = holderContents(events);
  const cases = caseGoods(events);
  files.push({
    name: "on-hand.csv",
    text: csv(
      ["Where", "Facility", "Wine gallons", "Proof", "Proof gallons", "Bottles"],
      [
        ...plant.vessels.map((v) => {
          const c = held.get(v.id);
          return [v.name, facility.get(v.facilityId), c?.wineGallons ?? 0, contentsProof(c), c?.proofGallons ?? 0, ""];
        }),
        ...[...cases].map(([holder, units]) => [nameOf(holder), facility.get(holder.split(":")[1] ?? ""), held.get(holder)?.wineGallons ?? 0, contentsProof(held.get(holder)), held.get(holder)?.proofGallons ?? 0, units]),
      ],
    ),
  });

  const months = events.map((e) => monthOf(e.happenedAt)).sort();
  for (const f of plant.facilities.filter((x) => x.kind === "dsp")) {
    const mine = events.filter((e) => e.facilityId === f.id);
    if (!mine.length) continue;
    const rows: unknown[][] = [];
    for (let m = months[0]; m <= monthOf(i.now); m = nextMonth(m)) {
      const period = i.periods.find((p) => p.facilityId === f.id && p.month === m);
      const reports = closedReports(period) ?? monthReports(events, f.id, m);
      for (const r of reports.reports)
        for (const l of r.lines) if (l.value !== 0) rows.push([m, period?.status ?? "open", r.id, r.revision, l.part, l.no, l.label, l.value, l.unit, period?.confirmation]);
    }
    files.push({ name: `reports-${f.name.replace(/[^\w-]+/g, "-").toLowerCase()}-${f.id.slice(-4)}.csv`, text: csv(["Month", "State", "Form", "Form date", "Part", "Line", "Label", "Value", "Unit", "Pay.gov confirmation"], rows) });
  }

  for (const [kind, rows] of Object.entries(i.records)) if (rows.length) files.push({ name: `records/${kind}.csv`, text: sheet(rows) });
  files.push({ name: "everything.json", text: JSON.stringify({ company: i.company, exportedAt: i.now, records: i.records }, null, 1) });
  files.unshift({ name: "README.txt", text: readme(i) });
  return files;
}

function readme(i: ExportInput): string {
  return `${i.company}
Exported from Proofline on ${i.now.toISOString().slice(0, 16).replace("T", " ")} UTC

ledger.csv          Every entry ever made, with who made it. Undone entries stay in, next to the entry that reversed them.
barrels.csv         Every barrel and what it holds now.
on-hand.csv         What is in each tank, and bottles in bond.
reports-*.csv       Every report line with a number on it, month by month. Closed months show the lines they were closed with.
records/            Each kind of record exactly as it is stored, one spreadsheet per kind.
everything.json     The same records in one file, for loading into another system.

Times are UTC. Proof gallons are the ones recorded on each entry. Text that starts with =, +, - or @ has an apostrophe in front so a spreadsheet doesn't run it.
Sign-in details, API keys and card details are not in the export.
`;
}

/** A file name for the download. */
export const exportName = (company: string, now: Date) => `${company.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "distillery"}-proofline-${now.toISOString().slice(0, 10)}.zip`;
