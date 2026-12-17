/**
 * The month's TTB report drafts, computed from the ledger. Every line keeps the ids
 * of the events behind it, so the screen can open them.
 *
 * Line numbers and wording are simplified (D-013). A compliance consultant who knows
 * distilled spirits plants maps them to the current 5110.40, 5110.11, 5110.28 and
 * 5000.24 before anyone files from them (D-005).
 */
import { type BondAccount, type LedgerEvent, monthStart, nextMonth, prevMonth, round2 } from "../ledger/model";

export type ReportId = "5110.40" | "5110.11" | "5110.28" | "5000.24";

export type ReportLine = {
  no: number;
  label: string;
  value: number;
  /** "pg" proof gallons, "usd" dollars, "count" barrels or units. */
  unit: "pg" | "usd" | "count";
  eventIds: string[];
  /** A line computed from other lines shows how. */
  formula?: string;
  flag?: string;
  total?: boolean;
};

export type Report = { id: ReportId; title: string; account: BondAccount | "excise"; lines: ReportLine[]; balanced: boolean; note?: string };

export type MonthReports = { month: string; facilityId: string; reports: Report[]; exciseDue: number; taxpaidPg: number };

/** Federal excise on distilled spirits, per proof gallon, as dated data (26 U.S.C. 5001). */
export const EXCISE_RATES = [
  {
    from: "2018-01-01",
    tiers: [
      { upTo: 100_000, rate: 2.7 },
      { upTo: 22_230_000, rate: 13.34 },
      { upTo: Infinity, rate: 13.5 },
    ],
  },
] as const;

/** Excise on `pg` proof gallons removed when `ytdBefore` were already removed this calendar year. */
export function excise(pg: number, ytdBefore: number, on: Date): number {
  const table = [...EXCISE_RATES].reverse().find((r) => new Date(r.from) <= on) ?? EXCISE_RATES[0];
  let left = pg;
  let at = ytdBefore;
  let tax = 0;
  for (const t of table.tiers) {
    if (left <= 0) break;
    const room = Math.max(0, t.upTo - at);
    const here = Math.min(room, left);
    tax += here * t.rate;
    left -= here;
    at += here;
  }
  return Math.round(tax * 100) / 100;
}

type Window = { before: LedgerEvent[]; during: LedgerEvent[] };

function windowOf(events: LedgerEvent[], month: string): Window {
  const start = monthStart(month);
  const end = monthStart(nextMonth(month));
  return { before: events.filter((e) => e.happenedAt < start), during: events.filter((e) => e.happenedAt >= start && e.happenedAt < end) };
}

/** The event a reversal undid has the reversal's type for reporting purposes. */
function kindOf(e: LedgerEvent, byId: Map<string, LedgerEvent>): string {
  if (e.type !== "reversal") return e.type;
  return byId.get(e.reverses ?? "")?.type ?? (e.data?.originalType as string) ?? "reversal";
}

/**
 * Sum of proof gallons moving into (sign +1) or out of an account for events of a kind.
 * A reversal counts against the line of the entry it undid.
 */
function flow(during: LedgerEvent[], byId: Map<string, LedgerEvent>, account: string, direction: "in" | "out", kinds: string[]) {
  let value = 0;
  const ids: string[] = [];
  for (const e of during) {
    const k = kindOf(e, byId);
    if (!kinds.includes(k)) continue;
    const isRev = e.type === "reversal";
    // A reversal swaps from and to; match it on the original's direction and subtract.
    const into = isRev ? e.fromAccount === account : e.toAccount === account;
    const outOf = isRev ? e.toAccount === account : e.fromAccount === account;
    if ((direction === "in" && into) || (direction === "out" && outOf)) {
      value += isRev ? -e.proofGallons : e.proofGallons;
      ids.push(e.id);
    }
  }
  return { value: round2(value), ids };
}

function onHand(events: LedgerEvent[], account: BondAccount) {
  let v = 0;
  const ids: string[] = [];
  for (const e of events) {
    if (e.toAccount !== account && e.fromAccount !== account) continue;
    if (e.toAccount === account) v += e.proofGallons;
    if (e.fromAccount === account) v -= e.proofGallons;
    if (e.toAccount !== e.fromAccount) ids.push(e.id);
  }
  return { value: round2(v), ids };
}

const line = (no: number, label: string, f: { value: number; ids: string[] }, extra: Partial<ReportLine> = {}): ReportLine => ({
  no,
  label,
  value: f.value,
  unit: "pg",
  eventIds: f.ids,
  ...extra,
});

const sum = (...ls: ReportLine[]) => ({ value: round2(ls.reduce((s, l) => s + l.value, 0)), ids: [] as string[] });

/** The three operations reports and the excise return for one facility and month. */
export function monthReports(allEvents: LedgerEvent[], facilityId: string, month: string): MonthReports {
  const events = allEvents.filter((e) => e.facilityId === facilityId);
  const byId = new Map(events.map((e) => [e.id, e]));
  const { before, during } = windowOf(events, month);
  const end = [...before, ...during];

  // 5110.40 Production
  const p1 = line(1, "On hand, first of month", onHand(before, "production"));
  const p2 = line(2, "Produced by distillation", flow(during, byId, "production", "in", ["distilled"]));
  const p3 = line(3, "Received, opening balances and gains", flow(during, byId, "production", "in", ["opening", "gain"]));
  const p4 = line(4, "Total", sum(p1, p2, p3), { formula: "1 + 2 + 3", total: true });
  const p5 = line(5, "Entered into storage (barrels filled)", flow(during, byId, "production", "out", ["barrel_filled"]));
  const p6 = line(6, "Transferred to processing", flow(during, byId, "production", "out", ["to_processing"]));
  const p7 = line(7, "Losses", flow(during, byId, "production", "out", ["loss"]));
  const p8 = line(8, "On hand, end of month", onHand(end, "production"));
  const p9 = line(9, "Total", sum(p5, p6, p7, p8), { formula: "5 + 6 + 7 + 8", total: true });

  // 5110.11 Storage
  const s1 = line(1, "On hand, first of month", onHand(before, "storage"));
  const s2 = line(2, "Deposited in storage (barrels filled)", flow(during, byId, "storage", "in", ["barrel_filled"]));
  const s3 = line(3, "Opening balances and gains", flow(during, byId, "storage", "in", ["opening", "gain"]));
  const s4 = line(4, "Total", sum(s1, s2, s3), { formula: "1 + 2 + 3", total: true });
  const s5 = line(5, "Transferred to processing (barrels dumped)", flow(during, byId, "storage", "out", ["barrel_dumped"]));
  const s6 = line(6, "Storage losses", flow(during, byId, "storage", "out", ["loss"]));
  const s7 = line(7, "On hand, end of month", onHand(end, "storage"));
  const s8 = line(8, "Total", sum(s5, s6, s7), { formula: "5 + 6 + 7", total: true });

  // 5110.28 Processing
  const r1 = line(1, "On hand, first of month", onHand(before, "processing"));
  const r2 = line(2, "Received from storage", flow(during, byId, "processing", "in", ["barrel_dumped"]));
  const r3 = line(3, "Received from production", flow(during, byId, "processing", "in", ["to_processing"]));
  const r4 = line(4, "Opening balances and gains", flow(during, byId, "processing", "in", ["opening", "gain"]));
  const r5 = line(5, "Total", sum(r1, r2, r3, r4), { formula: "1 + 2 + 3 + 4", total: true });
  const r6 = line(6, "Removed taxpaid", flow(during, byId, "processing", "out", ["removed_taxpaid"]));
  const r7 = line(7, "Processing and bottling losses", flow(during, byId, "processing", "out", ["loss"]));
  const r8 = line(8, "On hand, end of month", onHand(end, "processing"));
  const r9 = line(9, "Total", sum(r6, r7, r8), { formula: "6 + 7 + 8", total: true });
  const bottledEvents = during.filter((e) => kindOf(e, byId) === "bottled");
  const r10: ReportLine = {
    no: 10,
    label: "Bottles filled (units)",
    value: bottledEvents.reduce((s, e) => s + e.units, 0),
    unit: "count",
    eventIds: bottledEvents.map((e) => e.id),
  };

  // 5000.24 Excise
  const taxpaid = r6.value;
  const yearStart = new Date(Date.UTC(monthStart(month).getUTCFullYear(), 0, 1));
  const ytdBefore = flow(
    events.filter((e) => e.happenedAt >= yearStart && e.happenedAt < monthStart(month)),
    byId,
    "processing",
    "out",
    ["removed_taxpaid"],
  ).value;
  const tax = excise(Math.max(0, taxpaid), Math.max(0, ytdBefore), monthStart(month));
  const x1 = line(1, "Proof gallons removed taxpaid", { value: taxpaid, ids: r6.eventIds });
  const x2 = line(2, "Removed earlier this calendar year", { value: ytdBefore, ids: [] });
  const x3: ReportLine = { no: 3, label: "Tax due (reduced rate $2.70 on the first 100,000 PG a year)", value: tax, unit: "usd", eventIds: r6.eventIds, formula: "line 1 at the rates in force", total: true };

  const close = (a: ReportLine, b: ReportLine) => Math.abs(a.value - b.value) < 0.02;
  return {
    month,
    facilityId,
    taxpaidPg: taxpaid,
    exciseDue: tax,
    reports: [
      { id: "5110.40", title: "Production", account: "production", lines: [p1, p2, p3, p4, p5, p6, p7, p8, p9], balanced: close(p4, p9) },
      { id: "5110.11", title: "Storage", account: "storage", lines: [s1, s2, s3, s4, s5, s6, s7, s8], balanced: close(s4, s8) },
      { id: "5110.28", title: "Processing", account: "processing", lines: [r1, r2, r3, r4, r5, r6, r7, r8, r9, r10], balanced: close(r5, r9) },
      {
        id: "5000.24",
        title: "Excise tax return",
        account: "excise",
        lines: [x1, x2, x3],
        balanced: true,
        note: "Shown monthly. Small producers may file quarterly or yearly; check your filing frequency with TTB.",
      },
    ],
  };
}

/**
 * Flags loss lines that run at more than twice the average of the prior six months
 * that had any losses (spec F8).
 */
export function flagUnusual(current: MonthReports, history: MonthReports[]): MonthReports {
  const lossLines: Record<string, number> = { "5110.40": 7, "5110.11": 6, "5110.28": 7 };
  for (const report of current.reports) {
    const no = lossLines[report.id];
    if (!no) continue;
    const l = report.lines.find((x) => x.no === no);
    if (!l || l.value <= 0) continue;
    const past = history
      .map((h) => h.reports.find((r) => r.id === report.id)?.lines.find((x) => x.no === no)?.value ?? 0)
      .filter((v) => v > 0);
    if (!past.length) continue;
    const avg = past.reduce((s, v) => s + v, 0) / past.length;
    if (l.value > 2 * avg) l.flag = `${l.value.toFixed(2)} PG is ${(l.value / avg).toFixed(1)}x the average of the last ${past.length} months (${avg.toFixed(2)} PG).`;
  }
  return current;
}

/** The reports for `month` with the prior six months' comparison applied. */
export function reportsWithFlags(events: LedgerEvent[], facilityId: string, month: string): MonthReports {
  const history: MonthReports[] = [];
  let m = month;
  for (let i = 0; i < 6; i++) {
    m = prevMonth(m);
    history.push(monthReports(events, facilityId, m));
  }
  return flagUnusual(monthReports(events, facilityId, month), history);
}

/** Pay.gov asks for values in form order. The packet lists every line in that order. */
export type PacketField = { report: ReportId; no: number; label: string; value: string };
export function packetFields(m: MonthReports): PacketField[] {
  return m.reports.flatMap((r) =>
    r.lines.map((l) => ({
      report: r.id,
      no: l.no,
      label: l.label,
      value: l.unit === "usd" ? l.value.toFixed(2) : l.unit === "count" ? String(l.value) : l.value.toFixed(1),
    })),
  );
}
