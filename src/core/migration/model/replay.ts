/**
 * The proof before a switch: the last filed month is rebuilt from the old system's files and
 * compared line by line with the reports that were filed. It runs in memory. Nothing from a
 * replay reaches the distillery's own ledger.
 */
import { type BarrelState, type LedgerEvent, type NewEvent, barrelStates, monthStart, nextMonth, round2 } from "../../ledger/model";
import type { Sku, Vessel } from "../../plant/model";
import { type MonthReports, type ReportId, monthReports } from "../../reports/model";
import { type FileToPlan, type PlanRow, planFile } from "./plan";

/** "5110.11|I|22": one line of one filed form. */
export const lineKey = (form: ReportId, part: string, no: string) => `${form}|${part}|${no}`;

/** What was filed, by line. A line left out was never typed in; zero was filed as zero or blank. */
export type Filed = Record<string, number>;

export type ReplayInput = { orgId: string; facilityId: string; month: string; vessels: Vessel[]; skus: Sku[]; files: FileToPlan[] };
export type Replay = { reports: MonthReports; plans: { fileId: string; rows: PlanRow[] }[]; events: LedgerEvent[] };

const recorded = (events: NewEvent[], orgId: string): LedgerEvent[] => events.map((e) => ({ ...e, orgId, recordedAt: e.happenedAt, recordedBy: "Import", actor: "import", draftId: null }));

/** Rebuilds the month from its opening balances and its transactions. */
export function replay(i: ReplayInput): Replay {
  const base = { orgId: i.orgId, facilityId: i.facilityId, month: i.month, vessels: i.vessels, skus: i.skus };
  const plans: Replay["plans"] = [];
  const events: LedgerEvent[] = [];
  const barrels = [];
  for (const file of i.files.filter((f) => f.kind !== "transactions")) {
    const rows = planFile(file, { ...base, barrels: [], events: [] });
    plans.push({ fileId: file.id, rows });
    for (const r of rows) if (r.barrel) barrels.push(r.barrel);
    events.push(...recorded(rows.flatMap((r) => r.events), i.orgId));
  }
  const states: BarrelState[] = barrelStates(barrels, events, monthStart(nextMonth(i.month)));
  for (const file of i.files.filter((f) => f.kind === "transactions")) {
    const rows = planFile(file, { ...base, barrels: states, events: [] });
    plans.push({ fileId: file.id, rows });
    events.push(...recorded(rows.flatMap((r) => r.events), i.orgId));
  }
  return { reports: monthReports(events, i.facilityId, i.month), plans, events };
}

export type LineCheck = {
  key: string;
  form: ReportId;
  part: string;
  no: string;
  label: string;
  unit: string;
  filed: number;
  replayed: number;
  /** Replayed minus filed. */
  diff: number;
  state: "match" | "explained" | "open";
  /** Why it differs: worked out here, or written by a person. */
  cause: string | null;
  causeBy: "proofline" | "person" | null;
};

/** The lines each total adds up, so a total that is off only because its parts are says so. */
const TOTALS: Record<string, string[]> = {
  "5110.40|I|14": ["9", "11"],
  "5110.11|I|6": ["1", "2", "5"],
  "5110.11|I|23": ["1", "2", "5", "-17", "-22"],
  "5110.11|I|24": ["17", "22", "23"],
  "5110.28|I|8": ["1", "2", "7"],
  "5110.28|I|25": ["1", "2", "7", "-9", "-13", "-24"],
  "5110.28|I|26": ["9", "13", "24", "25"],
  "5110.28|II|31": ["27", "28", "30"],
  "5110.28|II|46": ["27", "28", "30", "-33", "-44"],
  "5110.28|II|47": ["33", "44", "46"],
  "5110.28|IV|67": ["49", "50", "51a", "51b", "52", "53", "54a", "54b", "54c", "55", "56", "57", "58", "59a", "59b", "60a", "60b", "61", "62", "63", "64", "65", "66"],
  "5000.24|tax|17": ["9"],
  "5000.24|tax|19": ["17", "18"],
  "5000.24|tax|21": ["19", "-20"],
};

const TOLERANCE = 0.06;
const near = (a: number, b: number, t = TOLERANCE) => Math.abs(a - b) <= t;
const pgText = (n: number) => `${Math.abs(n).toFixed(2)}`;

/**
 * Compares every line that was filed with the same line rebuilt. A cause is only given when the
 * numbers show it: rounding, a total carrying its parts' differences, the same amount sitting on
 * another line, a row still unmatched, or one entry of exactly that size. The rest stay open
 * until a person writes the cause.
 */
export function compare(filed: Filed, r: Replay, written: Record<string, string>): LineCheck[] {
  const checks: LineCheck[] = [];
  for (const report of r.reports.reports)
    for (const l of report.lines) {
      const key = lineKey(report.id, l.part, l.no);
      if (!(key in filed)) continue;
      const diff = round2(l.value - filed[key]);
      const whole = report.id === "5110.28" && l.part === "IV";
      const rounded = whole || Number.isInteger(filed[key]) ? 0.5 : Math.abs(filed[key] * 10 - Math.round(filed[key] * 10)) < 1e-6 ? 0.05 : 0;
      const matches = near(diff, 0, Math.max(0.011, rounded));
      const note = written[key]?.trim();
      checks.push({
        key,
        form: report.id,
        part: l.part,
        no: l.no,
        label: l.label,
        unit: l.unit,
        filed: filed[key],
        replayed: l.value,
        diff,
        state: matches ? "match" : note ? "explained" : "open",
        cause: matches ? (Math.abs(diff) > 0.011 ? "Rounding on the filed form." : null) : note || null,
        causeBy: matches ? null : note ? "person" : null,
      });
    }
  const by = new Map(checks.map((c) => [c.key, c]));
  const explain = (c: LineCheck, cause: string) => Object.assign(c, { state: "explained", cause, causeBy: "proofline" });
  const waiting = r.plans.flatMap((p) => p.rows.filter((x) => x.state === "unmatched" || x.state === "conflict"));
  for (const c of checks.filter((x) => x.state === "open")) {
    const at = `${c.form}|${c.part}|`;
    const parts = TOTALS[c.key];
    if (parts) {
      const known = parts.map((p) => ({ sign: p.startsWith("-") ? -1 : 1, line: by.get(at + p.replace("-", "")), no: p.replace("-", "") }));
      const carried = round2(known.reduce((s, k) => s + k.sign * (k.line && k.line.state !== "match" ? k.line.diff : 0), 0));
      const from = known.filter((k) => k.line && k.line.state !== "match").map((k) => k.no);
      if (from.length && near(carried, c.diff, TOLERANCE * (from.length + 1))) {
        explain(c, `Carries the difference on line${from.length === 1 ? "" : "s"} ${from.join(", ")}.`);
        continue;
      }
    }
    const moved = checks.find((o) => o !== c && o.form === c.form && !TOTALS[o.key] && !TOTALS[c.key] && o.state !== "match" && near(o.diff, -c.diff));
    if (moved) {
      explain(c, `The same ${pgText(c.diff)} is on line ${moved.no} (${moved.label.toLowerCase()}) instead.`);
      continue;
    }
    const missing = waiting.find((w) => {
      const pg = Number((w.values.proofGallons ?? "").replace(/,/g, ""));
      return Number.isFinite(pg) && pg > 0 && near(pg, Math.abs(c.diff));
    });
    if (missing && c.diff < 0) {
      explain(c, `Row ${missing.n} (${missing.title}) of the file isn't matched yet, and it is ${pgText(c.diff)}.`);
      continue;
    }
    const report = r.reports.reports.find((x) => x.id === c.form);
    const line = report?.lines.find((l) => l.no === c.no && l.part === c.part);
    const one = r.events.find((e) => line?.eventIds.includes(e.id) && c.diff > 0 && near(e.proofGallons, c.diff));
    if (one) explain(c, `One entry on ${one.happenedAt.toISOString().slice(0, 10)} is exactly ${pgText(c.diff)} and isn't in what was filed (row ${String(one.data?.row ?? "?")} of the file).`);
  }
  return checks;
}

export type ReplayResult = { matched: number; explained: number; open: number; total: number; done: boolean };
export function resultOf(checks: LineCheck[]): ReplayResult {
  const n = (s: LineCheck["state"]) => checks.filter((c) => c.state === s).length;
  const open = n("open");
  return { matched: n("match"), explained: n("explained"), open, total: checks.length, done: checks.length > 0 && open === 0 };
}

export type GapLine = { key: string; form: ReportId; no: string; label: string; unit: string; replayed: number };

/**
 * Lines the month rebuilds with a number on them, where nothing was typed from the filed report.
 * They have to be typed too (zero when the box was empty), or a real difference would stay hidden.
 * Totals follow from their parts, and the excise return may cover more than this month.
 */
export function untyped(filed: Filed, r: Replay): GapLine[] {
  return r.reports.reports
    .filter((x) => x.id !== "5000.24")
    .flatMap((x) => x.lines.map((l) => ({ key: lineKey(x.id, l.part, l.no), form: x.id, no: l.no, label: l.label, unit: l.unit, replayed: l.value })))
    .filter((l) => l.replayed !== 0 && !(l.key in filed) && !TOTALS[l.key]);
}

/** The filed lines that carry forward: what the last filed month ended with is what the first month here opens with. */
export const CARRIED = [
  { key: "5110.11|I|23", opens: "5110.11|I|1", label: "Spirits in storage (barrels)" },
  { key: "5110.28|I|25", opens: "5110.28|I|1", label: "Bulk spirits in processing" },
  { key: "5110.28|II|46", opens: "5110.28|II|27", label: "Bottled goods in bond" },
] as const;

export type OpeningCheck = { label: string; filed: number | null; opening: number; matches: boolean; /** What the month rebuilt to, when the filed line was wrong for a known reason. */ corrected: number | null };

/**
 * Opening balances here against the closing lines that were filed. When a filed closing line was
 * itself wrong and its cause is known, the rebuilt closing is the one to open with.
 */
export function openingChecks(filed: Filed, first: MonthReports, checks: LineCheck[] = []): OpeningCheck[] {
  return CARRIED.map((c) => {
    const [form, part, no] = c.opens.split("|");
    const opening = first.reports.find((r) => r.id === form)?.lines.find((l) => l.part === part && l.no === no)?.value ?? 0;
    const was = filed[c.key] ?? null;
    const line = checks.find((x) => x.key === c.key);
    const corrected = line?.state === "explained" ? line.replayed : null;
    const agrees = was !== null && near(was, opening, Number.isInteger(was) ? 0.5 : TOLERANCE);
    return { label: c.label, filed: was, opening, matches: agrees || (corrected !== null && near(corrected, opening)), corrected };
  });
}
