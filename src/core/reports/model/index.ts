/**
 * The month's TTB report drafts on the lines of the current forms, computed from the ledger.
 * Every line keeps the ids of the entries behind it, so the screen can open them.
 *
 * The printed lines are in forms.ts; how entries map to them is here. A compliance reviewer who
 * knows distilled spirits plants checks that mapping before anyone files from it (D-005, D-042).
 */
import { type BondAccount, type LedgerEvent, monthStart, nextMonth, prevMonth, round2 } from "../../ledger/model";
import {
  EXCISE_LINES,
  type FormLine,
  MATERIALS,
  type MaterialId,
  PROCESSING_BULK,
  PROCESSING_FINISHED,
  PROCESSING_KINDS,
  PRODUCTION_PART_1,
  REVISIONS,
  type ReportId,
  STORAGE,
} from "./forms";
import { COLUMNS, type SpiritKind, brandyRow, columnOf, familyOf, kindsOf, processingRow, whiskyRow } from "./kinds";

export { MAPPING, MATERIALS, REVISIONS, type MaterialId, type ReportId } from "./forms";
export { familyOf } from "./kinds";

/** "pg" proof gallons, "wg" wine gallons, "usd" dollars, "lb" pounds, "gal" gallons of material. */
export type Unit = "pg" | "wg" | "usd" | "lb" | "gal";

/** One box of a line that the form splits by kind of spirits. */
export type Cell = { id: string; label: string; value: number; unit: Unit };

export type ReportLine = {
  /** The number printed on the form: "14", "17(b)", "60a". */
  no: string;
  part: string;
  label: string;
  value: number;
  unit: Unit;
  eventIds: string[];
  /** The boxes of this line with something in them. */
  cells?: Cell[];
  /** A line computed from other lines shows how. */
  formula?: string;
  flag?: string;
  total?: boolean;
};

/** How the account moved in the month: what the form doesn't ask for but the numbers rest on. */
export type WorkingLine = { label: string; value: number; eventIds: string[] };

export type Report = {
  id: ReportId;
  title: string;
  revision: string;
  account: BondAccount | "excise";
  parts: { id: string; title: string }[];
  lines: ReportLine[];
  working: WorkingLine[];
  balanced: boolean;
  note?: string;
};

export type MonthReports = {
  month: string;
  facilityId: string;
  reports: Report[];
  exciseDue: number;
  taxpaidPg: number;
  /** Proof gallons removed taxpaid earlier in the same calendar year. */
  ytdBeforePg: number;
};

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

/** The event a reversal undid has the reversal's type for reporting purposes. */
function kindOf(e: LedgerEvent, byId: Map<string, LedgerEvent>): string {
  if (e.type !== "reversal") return e.type;
  return byId.get(e.reverses ?? "")?.type ?? (e.data?.originalType as string) ?? "reversal";
}

/** An amount with the entries behind it, split by the form's boxes. */
type Amount = { value: number; ids: string[]; boxes: Map<string, number> };
const nothing = (): Amount => ({ value: 0, ids: [], boxes: new Map() });

function put(a: Amount, box: string, value: number, id: string) {
  a.value += value;
  a.boxes.set(box, (a.boxes.get(box) ?? 0) + value);
  a.ids.push(id);
}

const add = (...amounts: Amount[]): Amount => {
  const out = nothing();
  for (const a of amounts) {
    out.value += a.value;
    for (const [k, v] of a.boxes) out.boxes.set(k, (out.boxes.get(k) ?? 0) + v);
  }
  return out;
};

const isCases = (holder: string | null) => Boolean(holder?.startsWith("cases:"));

/** One month of one facility, ready to be asked for amounts. */
class MonthLedger {
  readonly before: LedgerEvent[];
  readonly during: LedgerEvent[];
  private readonly byId: Map<string, LedgerEvent>;
  private readonly kinds: Map<string, SpiritKind>;
  /** Opening balances count as on hand when the ledger starts, and as found stock after that. */
  readonly startsHere: boolean;

  constructor(
    private readonly events: LedgerEvent[],
    readonly month: string,
    lookups: { byId: Map<string, LedgerEvent>; kinds: Map<string, SpiritKind> },
  ) {
    const start = monthStart(month);
    const end = monthStart(nextMonth(month));
    this.before = events.filter((e) => e.happenedAt < start);
    this.during = events.filter((e) => e.happenedAt >= start && e.happenedAt < end);
    this.byId = lookups.byId;
    this.kinds = lookups.kinds;
    this.startsHere = this.before.length === 0;
  }

  kind(e: LedgerEvent): SpiritKind {
    return this.kinds.get(e.id) ?? { spirit: null, distilledAt: null };
  }
  type(e: LedgerEvent) {
    return kindOf(e, this.byId);
  }
  private column(e: LedgerEvent) {
    const k = this.kind(e);
    return columnOf(k.spirit, k.distilledAt);
  }

  /**
   * Proof gallons moving into or out of an account this month, for entries of some types. A reversal
   * counts against the line of the entry it undid. `where` narrows by the holder on this side.
   */
  flow(account: BondAccount, direction: "in" | "out", types: string[], where: (holder: string | null) => boolean = () => true, during = this.during): Amount {
    const out = nothing();
    for (const e of during) {
      if (!types.includes(this.type(e))) continue;
      const isRev = e.type === "reversal";
      // A reversal swaps from and to; match it on the original's direction and subtract.
      const side = (direction === "in") !== isRev ? { account: e.toAccount, holder: e.toHolder } : { account: e.fromAccount, holder: e.fromHolder };
      if (side.account !== account || !where(side.holder)) continue;
      put(out, this.column(e), isRev ? -e.proofGallons : e.proofGallons, e.id);
    }
    return out;
  }

  /** Proof gallons in an account at the start or the end of the month. */
  onHand(account: BondAccount, at: "first" | "end", where: (holder: string | null) => boolean = () => true): Amount {
    const out = nothing();
    const list = at === "first" ? [...this.before, ...(this.startsHere ? this.during.filter((e) => this.type(e) === "opening") : [])] : [...this.before, ...this.during];
    for (const e of list) {
      const into = e.toAccount === account && where(e.toHolder);
      const outOf = e.fromAccount === account && where(e.fromHolder);
      if (into === outOf) continue;
      put(out, this.column(e), into ? e.proofGallons : -e.proofGallons, e.id);
    }
    return out;
  }

  /** Opening balances entered after the ledger began: stock that was found, not on hand at the start. */
  found(account: BondAccount, where?: (holder: string | null) => boolean): Amount {
    return this.startsHere ? nothing() : this.flow(account, "in", ["opening"], where);
  }

  /** Any other sum over this month's entries of some types, boxed by the caller. */
  tally(types: string[], boxOf: (e: LedgerEvent) => string | null, valueOf: (e: LedgerEvent) => number): Amount {
    const out = nothing();
    for (const e of this.during) {
      if (!types.includes(this.type(e))) continue;
      const box = boxOf(e);
      if (box) put(out, box, (e.type === "reversal" ? -1 : 1) * valueOf(e), e.id);
    }
    return out;
  }

  /** New or used cooperage for a barrel fill: what the entry says, else whether the ledger saw spirits in the barrel before. */
  cooperage(e: LedgerEvent): "new" | "used" {
    const fill = e.type === "reversal" ? (this.byId.get(e.reverses ?? "") ?? e) : e;
    if (fill.data?.cooperage === "new" || fill.data?.cooperage === "used") return fill.data.cooperage;
    const earlier = this.events.some((x) => x.id !== fill.id && x.toHolder === fill.toHolder && (x.type === "barrel_filled" || x.type === "opening") && x.happenedAt < fill.happenedAt);
    return earlier ? "used" : "new";
  }
}

const COLUMN_LABEL = new Map<string, string>(COLUMNS.map((c) => [c.id, c.label]));

/** Fills the printed lines of one part. Lines nothing maps to stay at zero, as on the form. */
function fill(part: string, printed: FormLine[], amounts: Record<string, Amount>, unit: Unit = "pg", cellLabel: (box: string) => string = (b) => COLUMN_LABEL.get(b) ?? b): ReportLine[] {
  return printed.map((p) => {
    const a = amounts[p.no] ?? nothing();
    const value = round2(a.value);
    const cells = [...a.boxes]
      .map(([id, v]) => ({ id, label: cellLabel(id), value: round2(v), unit }))
      .filter((c) => Math.abs(c.value) >= 0.005)
      .sort((x, y) => x.id.localeCompare(y.id));
    return {
      no: p.no,
      part,
      label: p.label,
      value,
      unit,
      eventIds: a.ids,
      ...(cells.length ? { cells } : {}),
      ...(p.total ? { formula: p.total, total: true } : {}),
      ...(value < -0.005 ? { flag: "Below zero because an entry from an earlier month was undone. The form takes no negative numbers: amend that month's report instead." } : {}),
    };
  });
}

const close = (a: number, b: number) => Math.abs(a - b) < 0.05;
const working = (label: string, a: Amount): WorkingLine => ({ label, value: round2(a.value), eventIds: a.ids });

function production(m: MonthLedger): Report {
  const start = m.onHand("production", "first");
  const end = m.onHand("production", "end");
  const distilled = m.flow("production", "in", ["distilled"]);
  const gains = add(m.flow("production", "in", ["gain"]), m.found("production"));
  const losses = m.flow("production", "out", ["loss"]);
  const toProcessing = m.flow("production", "out", ["to_processing"]);
  const toStorage = m.flow("production", "out", ["barrel_filled"]);
  const produced = add(toProcessing, toStorage);
  const quarterEnd = Number(m.month.slice(5)) % 3 === 0;

  const part1 = fill("I", PRODUCTION_PART_1, { "9": toProcessing, "11": toStorage, "14": produced, ...(quarterEnd ? { "17(b)": end } : {}) });

  // Parts II to IV split what was produced, so they add up to the matching columns of line 14.
  const leaving = ["barrel_filled", "to_processing"];
  const fromProduction = (e: LedgerEvent) => (e.type === "reversal" ? e.toAccount : e.fromAccount) === "production";
  const family = (e: LedgerEvent) => familyOf(m.kind(e).spirit);
  const column = (e: LedgerEvent) => columnOf(m.kind(e).spirit, m.kind(e).distilledAt);
  const pgOf = (e: LedgerEvent) => e.proofGallons;
  const high = m.tally(leaving, (e) => (fromProduction(e) && column(e) === "i" ? "b" : null), pgOf);
  const part2 = high.ids.length ? fill("II", [{ no: "8", label: "Kind of material (write it in)" }], { "8": high }, "pg", () => "Proof gallons") : [];

  const WHISKY = [
    { no: "1", label: "Bourbon" },
    { no: "2", label: "Corn" },
    { no: "3", label: "Rye" },
    { no: "4", label: "Light" },
    { no: "5", label: "Other whisky (write in the kind)" },
  ];
  const wood = { b: "New cooperage", c: "Used cooperage", d: "Deposited in tanks" } as Record<string, string>;
  const whisky = Object.fromEntries(
    WHISKY.map((r) => [
      r.no,
      m.tally(leaving, (e) => (fromProduction(e) && family(e) === "whisky" && whiskyRow(m.kind(e).spirit) === r.no ? (m.type(e) === "to_processing" ? "d" : m.cooperage(e) === "new" ? "b" : "c") : null), pgOf),
    ]),
  );
  const part3 = fill("III", WHISKY, whisky, "pg", (b) => wood[b]);
  const BRANDY = [
    { no: "1", label: "Grape brandy" },
    { no: "2", label: "All other brandy" },
    { no: "3", label: "Neutral grape brandy" },
    { no: "4", label: "All other neutral brandy" },
  ];
  const brandy = Object.fromEntries(BRANDY.map((r) => [r.no, m.tally(leaving, (e) => (fromProduction(e) && family(e) === "brandy" && brandyRow(m.kind(e)) === r.no ? "b" : null), pgOf)]));
  const part4 = fill("IV", BRANDY, brandy, "pg", () => "Proof gallons");

  const part6 = (Object.keys(MATERIALS) as MaterialId[]).flatMap((id) => {
    const row = MATERIALS[id];
    const used = m.tally(["mashed"], (e) => (Number((e.data?.materials as Record<string, number> | undefined)?.[id] ?? 0) > 0 ? "b" : null), (e) => Number((e.data?.materials as Record<string, number>)[id]));
    return fill("VI", [{ no: row.no, label: row.label }], { [row.no]: used }, row.unit, () => (row.unit === "lb" ? "Pounds" : "Gallons"));
  });

  const some = (ls: ReportLine[]) => ls.some((l) => l.value !== 0);
  return {
    id: "5110.40",
    title: "Production",
    revision: REVISIONS["5110.40"].revision,
    account: "production",
    parts: [
      { id: "I", title: "Part I. Transactions" },
      ...(part2.length ? [{ id: "II", title: "Part II. Spirits of 190° or more, by material" }] : []),
      ...(some(part3) ? [{ id: "III", title: "Part III. Whisky by kind and cooperage used" }] : []),
      ...(some(part4) ? [{ id: "IV", title: "Part IV. Brandy by kind" }] : []),
      { id: "VI", title: "Part VI. Materials used" },
    ],
    lines: [...part1, ...part2, ...(some(part3) ? part3 : []), ...(some(part4) ? part4 : []), ...part6],
    working: [
      working("On hand in production, first of month", start),
      working("Came off the still", distilled),
      working("Gains", gains),
      working("Left production (line 14)", { ...produced, ids: [...toProcessing.ids, ...toStorage.ids] }),
      working("Losses in production", losses),
      working("On hand in production, end of month", end),
    ],
    balanced: close(start.value + distilled.value + gains.value, produced.value + losses.value + end.value),
    note: "The form counts spirits as produced when they leave the production account, so line 14 can differ from what came off the still.",
  };
}

function storage(m: MonthLedger): Report {
  const start = m.onHand("storage", "first");
  const deposited = m.flow("storage", "in", ["barrel_filled"]);
  const gains = add(m.flow("storage", "in", ["gain"]), m.found("storage"));
  gains.ids = [...m.flow("storage", "in", ["gain"]).ids, ...m.found("storage").ids];
  const toProcessing = m.flow("storage", "out", ["barrel_dumped"]);
  const losses = m.flow("storage", "out", ["loss"]);
  const end = m.onHand("storage", "end");
  const inTotal = add(start, deposited, gains);
  const outTotal = add(toProcessing, losses, end);
  return {
    id: "5110.11",
    title: "Storage",
    revision: REVISIONS["5110.11"].revision,
    account: "storage",
    parts: [{ id: "I", title: "Transactions, domestic spirits" }],
    lines: fill("I", STORAGE, { "1": start, "2": deposited, "5": gains, "6": inTotal, "17": toProcessing, "22": losses, "23": end, "24": outTotal }),
    working: [],
    balanced: close(inTotal.value, outTotal.value),
  };
}

function processing(m: MonthLedger): Report {
  const bulk = (h: string | null) => !isCases(h);
  const start = m.onHand("processing", "first", bulk);
  const received = m.flow("processing", "in", ["barrel_dumped", "to_processing"]);
  const gains = m.flow("processing", "in", ["gain"], bulk);
  const found = m.found("processing", bulk);
  const bottledOut = m.flow("processing", "out", ["bottled"], bulk);
  const bulkTaxpaid = m.flow("processing", "out", ["removed_taxpaid"], bulk);
  const bulkLoss = m.flow("processing", "out", ["loss"], bulk);
  const end = m.onHand("processing", "end", bulk);
  const bulkIn = add(start, received, gains, found);
  const bulkOut = add(bottledOut, bulkTaxpaid, bulkLoss, end);

  const fStart = m.onHand("processing", "first", isCases);
  const bottledIn = m.flow("processing", "in", ["bottled"], isCases);
  const over = m.flow("processing", "in", ["gain"], isCases);
  const fFound = m.found("processing", isCases);
  const taxpaid = m.flow("processing", "out", ["removed_taxpaid"], isCases);
  const fLoss = m.flow("processing", "out", ["loss"], isCases);
  const fEnd = m.onHand("processing", "end", isCases);
  const fIn = add(fStart, bottledIn, over, fFound);
  const fOut = add(taxpaid, fLoss, fEnd);
  const both = (a: Amount, b: Amount): Amount => ({ ...add(a, b), ids: [...a.ids, ...b.ids] });
  // Parts I and II have one box per line, so the split by kind stays off them.
  const plain = (a: Amount): Amount => ({ ...a, boxes: new Map() });
  const flat = (r: Record<string, Amount>) => Object.fromEntries(Object.entries(r).map(([k, a]) => [k, plain(a)]));

  const kinds = Object.fromEntries(
    PROCESSING_KINDS.map((row) => {
      const all = row.no === "67";
      const inRow = (e: LedgerEvent) => all || processingRow(m.kind(e)) === row.no;
      const dumped = m.tally(["barrel_dumped", "to_processing"], (e) => (inRow(e) ? "b" : null), (e) => e.proofGallons);
      const bottled = m.tally(["bottled"], (e) => (inRow(e) ? "d" : null), (e) => e.wineGallons);
      return [row.no, { dumped, bottled }];
    }),
  );
  const part4: ReportLine[] = PROCESSING_KINDS.map((row) => {
    const { dumped, bottled } = kinds[row.no];
    const cells: Cell[] = [
      { id: "b", label: "Bulk spirits dumped into processing, whole proof gallons", value: Math.round(dumped.value), unit: "pg" },
      { id: "d", label: "Bottled, whole wine gallons", value: Math.round(bottled.value), unit: "wg" },
    ];
    const kept = cells.filter((c) => c.value !== 0);
    return {
      no: row.no,
      part: "IV",
      label: row.label,
      value: Math.round(dumped.value),
      unit: "pg",
      eventIds: row.no === "67" ? [] : [...dumped.ids, ...bottled.ids],
      ...(kept.length ? { cells: kept } : {}),
      ...(row.total ? { formula: row.total, total: true } : {}),
    };
  });

  return {
    id: "5110.28",
    title: "Processing",
    revision: REVISIONS["5110.28"].revision,
    account: "processing",
    parts: [
      { id: "I", title: "Part I. Bulk ingredients, spirits" },
      { id: "II", title: "Part II. Finished products, bottled" },
      { id: "IV", title: "Part IV. Beverage spirits by kind" },
    ],
    lines: [
      ...fill("I", PROCESSING_BULK, flat({ "1": start, "2": received, "7": both(gains, found), "8": bulkIn, "9": bottledOut, "13": bulkTaxpaid, "24": bulkLoss, "25": end, "26": bulkOut })),
      ...fill("II", PROCESSING_FINISHED, flat({ "27": fStart, "28": bottledIn, "30": both(over, fFound), "31": fIn, "33": taxpaid, "44": fLoss, "46": fEnd, "47": fOut })),
      ...part4,
    ],
    working: [],
    balanced: close(bulkIn.value, bulkOut.value) && close(fIn.value, fOut.value),
  };
}

type FacilityLedger = { events: LedgerEvent[]; byId: Map<string, LedgerEvent>; kinds: Map<string, SpiritKind> };
const ledgers = new WeakMap<LedgerEvent[], Map<string, FacilityLedger>>();

/** One facility's entries with their kinds, worked out once per loaded ledger: a page asks for many months of it. */
function facilityLedger(all: LedgerEvent[], facilityId: string): FacilityLedger {
  let byFacility = ledgers.get(all);
  if (!byFacility) ledgers.set(all, (byFacility = new Map()));
  let found = byFacility.get(facilityId);
  if (!found || found.events.length !== all.filter((e) => e.facilityId === facilityId).length) {
    const events = all.filter((e) => e.facilityId === facilityId);
    byFacility.set(facilityId, (found = { events, byId: new Map(events.map((e) => [e.id, e])), kinds: kindsOf(events) }));
  }
  return found;
}

/** The three operations reports and the excise return for one facility and month. */
export function monthReports(allEvents: LedgerEvent[], facilityId: string, month: string): MonthReports {
  const { events, ...lookups } = facilityLedger(allEvents, facilityId);
  const m = new MonthLedger(events, month, lookups);
  const removed = m.flow("processing", "out", ["removed_taxpaid"]);
  const yearStart = new Date(Date.UTC(monthStart(month).getUTCFullYear(), 0, 1));
  const earlier = m.flow("processing", "out", ["removed_taxpaid"], undefined, m.before.filter((e) => e.happenedAt >= yearStart));
  const taxpaidPg = round2(removed.value);
  const ytdBeforePg = round2(earlier.value);
  const tax = excise(Math.max(0, taxpaidPg), Math.max(0, ytdBeforePg), monthStart(month));
  const due: Amount = { value: tax, ids: removed.ids, boxes: new Map() };
  const sum: Amount = { ...due, ids: [] };
  return {
    month,
    facilityId,
    taxpaidPg,
    ytdBeforePg,
    exciseDue: tax,
    reports: [
      production(m),
      storage(m),
      processing(m),
      {
        id: "5000.24",
        title: "Excise tax return",
        revision: REVISIONS["5000.24"].revision,
        account: "excise",
        parts: [{ id: "tax", title: "Calculation of tax due" }],
        lines: fill("tax", EXCISE_LINES, { "9": due, "17": sum, "19": sum, "21": sum }, "usd"),
        working: [
          { label: "Proof gallons removed taxpaid this month", value: taxpaidPg, eventIds: removed.ids },
          { label: "Proof gallons removed earlier this calendar year", value: ytdBeforePg, eventIds: [] },
        ],
        balanced: true,
        note: "One month's tax. If you file twice a month, quarterly or yearly, add up the periods your return covers. The reduced rate, $2.70 on the first 100,000 proof gallons a year, is shared by every plant under the same control.",
      },
    ],
  };
}

/**
 * Flags loss lines that run at more than twice the average of the prior six months
 * that had any losses (spec F8).
 */
export function flagUnusual(current: MonthReports, history: MonthReports[]): MonthReports {
  const lossLines: Partial<Record<ReportId, string>> = { "5110.11": "22", "5110.28": "24" };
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

/** One box to copy into Pay.gov. */
export type PacketField = { report: ReportId; no: string; column: string | null; label: string; value: string };

const typed = (v: number, unit: Unit) => (unit === "lb" || unit === "gal" ? String(Math.round(v)) : v.toFixed(2));

/** The boxes with something to enter, in form order. Every other box stays blank. */
export function packetFields(m: MonthReports): PacketField[] {
  return m.reports.flatMap((r) =>
    r.lines
      .filter((l) => l.value !== 0 || l.cells?.length || (l.total && l.part !== "IV"))
      .flatMap((l): PacketField[] => {
        const whole = r.id === "5110.28" && l.part === "IV";
        const cells = (l.cells ?? []).map((c) => ({ report: r.id, no: l.no, column: `(${c.id})`, label: `${l.label}: ${c.label}`, value: whole ? String(c.value) : typed(c.value, c.unit) }));
        // Forms split by kind have a total box at the end of each line; the parts below them don't.
        const splitByKind = (r.id === "5110.40" && l.part === "I") || r.id === "5110.11";
        if (cells.length && !splitByKind) return cells;
        return [...cells, { report: r.id, no: l.no, column: splitByKind ? "Total" : null, label: splitByKind ? `${l.label}: total` : l.label, value: typed(l.value, l.unit) }];
      }),
  );
}
