/**
 * The agents. Each one reads the ledger and the month's inputs and proposes work as a
 * draft. A person approves, edits or rejects every draft; nothing posts before that.
 * Agents never file, pay, send or post to a closed month. Every number in a draft comes
 * from a ledger computation here, never from a language model (spec F14).
 *
 * - Reconciler: point-of-sale bottles sold against bottles removed taxpaid.
 * - Capture: a supplier invoice made into a receipt, with prices checked against the last order.
 * - Warehouse: a barrel regauge against book, compared with barrels like it.
 * - Close: when nothing else is waiting, the month's reports, flagged lines and excise, ready to close.
 */
import { type Period, isLocked, statusOf } from "../close/model";
import {
  type BarrelState,
  type LedgerEvent,
  type NewEvent,
  InvalidEntry,
  barrelStates,
  bottleProofGallons,
  exceptions,
  monthLabel,
  monthOf,
  proofGallons,
  reversedIds,
  round2,
} from "../ledger/model";
import { adjustmentEvent, removalEvent } from "../floor/model";
import type { Plant } from "../plant/queries";
import { money } from "../plant/model";
import { type MonthReports, reportsWithFlags } from "../reports/model";

export type AgentName = "reconciler" | "capture" | "warehouse" | "close";
export type DraftStatus = "pending" | "approved" | "rejected" | "superseded";

export type Draft = {
  id: string;
  orgId: string;
  facilityId: string;
  key: string;
  agent: AgentName;
  month: string;
  params: Record<string, unknown>;
  status: DraftStatus;
  editedBy: string | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  reason: string | null;
  createdAt: Date;
};

export type PosSale = { id: string; orgId: string; facilityId: string; soldOn: string; skuId: string; units: number; channel: string; importedAt: Date };
export type BillLine = { item: string; qty: number; unit: string; unitCents: number; account?: string };
export type SupplierBill = { id: string; orgId: string; facilityId: string; supplier: string; reference: string | null; billedOn: string; lines: BillLine[]; createdBy: string; createdAt: Date };

export type AgentInputs = { events: LedgerEvent[]; plant: Plant; pos: PosSale[]; bills: SupplierBill[]; drafts: Draft[]; periods: Period[]; now: Date };

export type Candidate = Pick<Draft, "key" | "agent" | "facilityId" | "month" | "params">;

export const AGENTS: Record<AgentName, { name: string; does: string }> = {
  reconciler: { name: "Reconciler", does: "Matches point-of-sale bottles to taxpaid removals." },
  capture: { name: "Capture", does: "Turns supplier invoices into receipts and checks prices." },
  warehouse: { name: "Warehouse", does: "Checks every barrel regauge against book and against barrels like it." },
  close: { name: "Close", does: "Drafts the month's reports and says when the month is ready to close." },
};

export class DraftNotPending extends Error {
  constructor() {
    super("That draft was already decided.");
  }
}

const live = (events: LedgerEvent[]) => {
  const undone = reversedIds(events);
  return events.filter((e) => !undone.has(e.id) && e.type !== "reversal");
};

/** The month a facility is working on: the oldest finished month that isn't closed, else this month. */
export function workingMonth(events: LedgerEvent[], periods: Period[], facilityId: string, now: Date): string {
  const current = monthOf(now);
  const months = [...new Set(events.filter((e) => e.facilityId === facilityId).map((e) => monthOf(e.happenedAt)))].filter((m) => m < current).sort();
  return months.find((m) => !isLocked(statusOf(periods, facilityId, m))) ?? current;
}

// ---------- Reconciler ----------
function reconcile(i: AgentInputs, facilityId: string, month: string): Candidate[] {
  const sold = new Map<string, { units: number; last: string }>();
  for (const s of i.pos) {
    if (s.facilityId !== facilityId || !s.soldOn.startsWith(month)) continue;
    const c = sold.get(s.skuId) ?? { units: 0, last: s.soldOn };
    c.units += s.units;
    if (s.soldOn > c.last) c.last = s.soldOn;
    sold.set(s.skuId, c);
  }
  const out: Candidate[] = [];
  for (const [skuId, s] of sold) {
    const removed = removedForPos(i.events, facilityId, month, skuId);
    const diff = s.units - removed;
    if (diff <= 0) continue;
    out.push({
      key: `rec:${facilityId}:${month}:${skuId}:${s.units}:${removed}`,
      agent: "reconciler",
      facilityId,
      month,
      params: { skuId, posUnits: s.units, removedUnits: removed, units: diff, soldOn: s.last },
    });
  }
  return out;
}

function removedForPos(events: LedgerEvent[], facilityId: string, month: string, skuId: string) {
  return live(events)
    .filter((e) => e.type === "removed_taxpaid" && e.facilityId === facilityId && e.skuId === skuId && monthOf(e.happenedAt) === month && e.data?.channel === "tasting room")
    .reduce((s, e) => s + e.units, 0);
}

// ---------- Capture ----------
function capture(i: AgentInputs): Candidate[] {
  return i.bills.map((b) => ({
    key: `cap:${b.id}`,
    agent: "capture" as const,
    facilityId: b.facilityId,
    month: b.billedOn.slice(0, 7),
    params: { billId: b.id, lines: b.lines },
  }));
}

/** The last price paid for an item, from approved receipts before this bill. */
function lastPrice(events: LedgerEvent[], item: string, before: string): number | null {
  const prior = live(events)
    .filter((e) => e.type === "received" && e.happenedAt.toISOString().slice(0, 10) < before)
    .sort((a, b) => b.happenedAt.getTime() - a.happenedAt.getTime());
  for (const e of prior) {
    const l = ((e.data?.lines as BillLine[] | undefined) ?? []).find((x) => x.item.toLowerCase() === item.toLowerCase());
    if (l) return l.unitCents;
  }
  return null;
}

// ---------- Warehouse ----------
function warehouse(i: AgentInputs): Candidate[] {
  const settled = new Set(i.events.filter((e) => e.data?.gaugeId).map((e) => e.data?.gaugeId as string));
  return live(i.events)
    .filter((e) => e.type === "gauged" && !settled.has(e.id))
    .map((g) => ({
      key: `wh:${g.id}`,
      agent: "warehouse" as const,
      facilityId: g.facilityId,
      month: monthOf(g.happenedAt),
      params: { gaugeId: g.id, barrelId: g.data?.barrelId, wineGallons: g.wineGallons, proof: g.proof },
    }));
}

/** Loss on a regauge as a share of book proof gallons. */
const lossShare = (book: number, gauged: number) => (book > 0 ? (book - gauged) / book : 0);

/** Other regauges of barrels holding the same spirit, for comparison. */
function peers(i: AgentInputs, gauge: LedgerEvent, barrels: BarrelState[]) {
  const settled = new Set(i.events.filter((e) => e.data?.gaugeId).map((e) => e.data?.gaugeId as string));
  const spirit = barrels.find((b) => b.id === gauge.data?.barrelId)?.spirit;
  return live(i.events)
    .filter((e) => e.type === "gauged" && settled.has(e.id) && e.data?.barrelId !== gauge.data?.barrelId)
    .filter((e) => !spirit || barrels.find((b) => b.id === e.data?.barrelId)?.spirit === spirit)
    .map((e) => ({ event: e, share: lossShare(Number(e.data?.bookProofGallons ?? 0), e.proofGallons) }))
    .slice(-8);
}

// ---------- Close ----------
function close(i: AgentInputs, pendingOther: Candidate[], facilityId: string, month: string): Candidate[] {
  if (month >= monthOf(i.now)) return [];
  if (isLocked(statusOf(i.periods, facilityId, month)) || statusOf(i.periods, facilityId, month) === "ready") return [];
  const waiting = i.drafts.some((d) => d.status === "pending" && d.agent !== "close" && d.facilityId === facilityId && d.month <= month) || pendingOther.some((c) => c.facilityId === facilityId && c.month <= month);
  if (waiting) return [];
  const names = holderNames(i.plant);
  if (exceptions(i.events.filter((e) => e.facilityId === facilityId), names).length) return [];
  const n = i.events.filter((e) => e.facilityId === facilityId && monthOf(e.happenedAt) <= month).length;
  return [{ key: `close:${facilityId}:${month}:${n}`, agent: "close", facilityId, month, params: { month, events: n } }];
}

export function holderNames(plant: Plant): Map<string, string> {
  const m = new Map<string, string>();
  for (const v of plant.vessels) m.set(v.id, v.name);
  for (const b of plant.barrels) m.set(b.id, `Barrel ${b.number}`);
  for (const s of plant.skus) for (const f of plant.facilities) m.set(`cases:${f.id}:${s.id}`, `${s.name} case goods`);
  return m;
}

/**
 * Runs every agent and returns the drafts that don't exist yet, plus the ids of pending
 * drafts that newer work has made stale: close drafts, and removals whose sales have moved on.
 */
export function runAgents(i: AgentInputs): { add: Candidate[]; supersede: string[] } {
  // A refund can bring sales back to an earlier count, so a removal that went stale may be drafted again.
  const known = new Set(i.drafts.filter((d) => !(d.agent === "reconciler" && d.status === "superseded")).map((d) => d.key));
  const fresh: Candidate[] = [];
  const dsps = i.plant.facilities.filter((f) => f.kind === "dsp");
  const lockedMonth = (c: Candidate) => isLocked(statusOf(i.periods, c.facilityId, c.month));
  const staleRemovals: string[] = [];
  for (const f of dsps) {
    const month = workingMonth(i.events, i.periods, f.id, i.now);
    const now = reconcile(i, f.id, month);
    fresh.push(...now);
    // Each new sale makes a new draft for the whole gap. Approving an older one as well would remove the bottles twice.
    const current = new Set(now.map((c) => c.key));
    staleRemovals.push(...i.drafts.filter((d) => d.status === "pending" && d.agent === "reconciler" && d.facilityId === f.id && d.month === month && !current.has(d.key)).map((d) => d.id));
  }
  fresh.push(...capture(i), ...warehouse(i));
  const add = fresh.filter((c) => !known.has(c.key) && !lockedMonth(c));
  for (const f of dsps) {
    const month = workingMonth(i.events, i.periods, f.id, i.now);
    add.push(...close(i, add, f.id, month).filter((c) => !known.has(c.key)));
  }
  const newCloseKeys = new Set(add.filter((c) => c.agent === "close").map((c) => `${c.facilityId}:${c.month}`));
  // A pending close draft goes stale when its month gained events or new drafts appeared.
  const supersede = i.drafts
    .filter((d) => d.status === "pending" && d.agent === "close")
    .filter((d) => newCloseKeys.has(`${d.facilityId}:${d.month}`) || add.some((c) => c.agent !== "close" && c.facilityId === d.facilityId && c.month <= d.month))
    .map((d) => d.id);
  return { add, supersede: [...staleRemovals, ...supersede] };
}

// ---------- what a draft shows ----------
export type DraftRow = { cells: string[]; hot?: boolean };
export type DraftField = { key: string; label: string; value: number; unit: string; step: string; min: number; max: number };
export type DraftView = {
  title: string;
  summary: string;
  source: string;
  rowsHead: string[];
  rows: DraftRow[];
  proposal: string[];
  fields: DraftField[];
  flagged: boolean;
  /** A small comparison chart: label, value, highlighted. */
  chart: { label: string; value: number; hot?: boolean }[] | null;
  chartUnit: string;
  approveLabel: string;
  rejectLabel: string;
  reports?: MonthReports;
};

const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

/** What a draft says on its card, computed from the ledger as it is now. */
export function describe(d: Draft, i: AgentInputs): DraftView {
  const sku = (id: unknown) => i.plant.skus.find((s) => s.id === id);
  const facility = i.plant.facilities.find((f) => f.id === d.facilityId);
  if (d.agent === "reconciler") {
    const s = sku(d.params.skuId);
    const units = Number(d.params.units);
    const pg = s ? bottleProofGallons(s.sizeMl, s.proof, units) : 0;
    const sales = i.pos.filter((p) => p.skuId === d.params.skuId && p.facilityId === d.facilityId && p.soldOn.startsWith(d.month));
    return {
      title: `Point of sale shows ${d.params.posUnits} bottles of ${s?.name ?? "a product"} sold; ${d.params.removedUnits} were removed taxpaid`,
      summary: `${units} bottle${units === 1 ? "" : "s"} left the tasting room without a taxpaid removal. Recording them adds ${fmt(pg)} PG to ${monthLabel(d.month)}'s excise.`,
      source: `Point-of-sale import, ${sales.length} sale${sales.length === 1 ? "" : "s"} in ${monthLabel(d.month, "short")}`,
      rowsHead: ["Date", "Product", "Bottles", "Channel"],
      rows: sales.slice(-12).map((p) => ({ cells: [p.soldOn, s?.code ?? "", String(p.units), p.channel] })),
      proposal: [`Remove ${units} × ${s?.name ?? "bottles"} taxpaid on ${d.params.soldOn}`, `${fmt(pg)} PG from processing to removed taxpaid (5110.28 line 33, 5000.24 line 9)`],
      fields: [{ key: "units", label: "Bottles to remove", value: units, unit: "bottles", step: "1", min: 1, max: Number(d.params.posUnits) }],
      flagged: false,
      chart: null,
      chartUnit: "",
      approveLabel: "Record removal",
      rejectLabel: "Reject",
    };
  }
  if (d.agent === "capture") {
    const bill = i.bills.find((b) => b.id === d.params.billId);
    const lines = (d.params.lines as BillLine[]) ?? [];
    const total = lines.reduce((s, l) => s + l.qty * l.unitCents, 0);
    const rows: DraftRow[] = lines.map((l) => {
      const last = bill ? lastPrice(i.events, l.item, bill.billedOn) : null;
      const up = last !== null && l.unitCents > last * 1.03;
      const noAccount = !l.account;
      return {
        cells: [l.item, `${fmt(l.qty, 0)} ${l.unit}`, money(l.unitCents), money(l.qty * l.unitCents), up ? `Up from ${money(last as number)}` : noAccount ? "No account yet" : "Matches"],
        hot: up || noAccount,
      };
    });
    const flags = rows.filter((r) => r.hot).length;
    return {
      title: `Invoice from ${bill?.supplier ?? "a supplier"} made into a receipt${flags ? `, ${flags} line${flags === 1 ? "" : "s"} to check` : ""}`,
      summary: `${lines.length} line${lines.length === 1 ? "" : "s"}, ${money(total)}. Approving records the receipt so cost of goods and the books carry it.`,
      source: `${bill?.supplier ?? "Supplier"} invoice ${bill?.reference ?? ""} dated ${bill?.billedOn ?? ""}`.trim(),
      rowsHead: ["Item", "Qty", "Unit price", "Amount", "Check"],
      rows,
      proposal: [`Receive ${lines.length} line${lines.length === 1 ? "" : "s"} from ${bill?.supplier ?? "the supplier"}, total ${money(total)}`],
      fields: lines.map((l, n) => ({ key: `price${n}`, label: `${l.item} unit price`, value: l.unitCents / 100, unit: "$", step: "0.01", min: 0, max: 1_000_000 })),
      flagged: flags > 0,
      chart: null,
      chartUnit: "",
      approveLabel: "Record receipt",
      rejectLabel: "Reject",
    };
  }
  if (d.agent === "warehouse") {
    const barrels = barrelStates(i.plant.barrels, i.events, i.now);
    const gauge = i.events.find((e) => e.id === d.params.gaugeId);
    const b = barrels.find((x) => x.id === d.params.barrelId);
    const book = Number(gauge?.data?.bookProofGallons ?? b?.proofGallons ?? 0);
    const wg = Number(d.params.wineGallons);
    const proof = Number(d.params.proof);
    const gpg = proofGallons(wg, proof);
    const share = lossShare(book, gpg);
    const ps = gauge ? peers(i, gauge, barrels) : [];
    const avg = ps.length ? ps.reduce((s, p) => s + p.share, 0) / ps.length : 0;
    const flagged = share > 0.02 && ps.length > 0 && share > avg * 2;
    const diff = round2(gpg - book);
    return {
      title: flagged
        ? `Barrel ${b?.number ?? ""} lost ${fmt(share * 100, 1)}% on regauge, ${fmt(share / (avg || 1), 1)}× the average of barrels like it`
        : `Barrel ${b?.number ?? ""} regauged: ${diff <= 0 ? `${fmt(-diff)} PG loss` : `${fmt(diff)} PG gain`} against book`,
      summary: `Book ${fmt(book)} PG, gauged ${fmt(wg)} wine gallons at ${fmt(proof, 1)} proof = ${fmt(gpg)} PG.${b?.spirit ? ` ${b.spirit}, ${b.ageDays} days in wood.` : ""}`,
      source: `Regauge by ${gauge?.recordedBy ?? "the floor"} on ${gauge?.happenedAt.toISOString().slice(0, 10) ?? ""}`,
      rowsHead: ["Barrel", "Book PG", "Gauged PG", "Loss"],
      rows: [
        { cells: [b?.number ?? "", fmt(book), fmt(gpg), `${fmt(share * 100, 1)}%`], hot: flagged },
        ...ps.map((p) => {
          const pb = barrels.find((x) => x.id === p.event.data?.barrelId);
          return { cells: [pb?.number ?? "", fmt(Number(p.event.data?.bookProofGallons ?? 0)), fmt(p.event.proofGallons), `${fmt(p.share * 100, 1)}%`] };
        }),
      ],
      proposal: [
        diff <= 0 ? `Post a storage loss of ${fmt(-diff)} PG on barrel ${b?.number ?? ""} (5110.11 line 22)` : `Post a storage gain of ${fmt(diff)} PG on barrel ${b?.number ?? ""} (5110.11 line 5)`,
        flagged ? "Or reject to recheck the barrel before accepting." : "",
      ].filter(Boolean),
      fields: [
        { key: "wineGallons", label: "Wine gallons", value: wg, unit: "wg", step: "0.01", min: 0.01, max: 200 },
        { key: "proof", label: "Proof", value: proof, unit: "proof", step: "0.1", min: 1, max: 200 },
      ],
      flagged,
      chart: [{ label: b?.number ?? "This", value: round2(share * 100), hot: true }, ...ps.map((p) => ({ label: barrels.find((x) => x.id === p.event.data?.barrelId)?.number ?? "", value: round2(p.share * 100) }))],
      chartUnit: "% lost",
      approveLabel: diff <= 0 ? "Accept the loss" : "Accept the gain",
      rejectLabel: "Recheck first",
    };
  }
  // close
  const reports = reportsWithFlags(i.events, d.facilityId, d.month);
  const flaggedLines = reports.reports.flatMap((r) => r.lines.filter((l) => l.flag).map((l) => ({ r, l })));
  return {
    title: `${monthLabel(d.month)} is ready to close${facility ? ` at ${facility.name}` : ""}`,
    summary: `Every draft is decided and every account balances. ${flaggedLines.length ? `${flaggedLines.length} line${flaggedLines.length === 1 ? "" : "s"} flagged against the last six months. ` : ""}Estimated excise ${money(Math.round(reports.exciseDue * 100))} on ${fmt(reports.taxpaidPg)} PG removed taxpaid.`,
    source: `${Number(d.params.events)} ledger entries through ${monthLabel(d.month, "short")}`,
    rowsHead: ["Report", "Line", "Value", "Check"],
    rows: reports.reports.flatMap((r) =>
      r.lines
        .filter((l) => (l.total && l.part !== "IV") || l.flag || l.no === "1" && l.part === "I" || l.no === "9" && l.unit === "usd")
        .map((l) => ({ cells: [r.id, `${l.no}. ${l.label}`, l.unit === "usd" ? money(Math.round(l.value * 100)) : fmt(l.value), l.flag ? "Flagged" : r.balanced ? "Balances" : "Off"], hot: Boolean(l.flag) || !r.balanced })),
    ),
    proposal: ["Mark the month ready to close with the four report drafts attached", "Then close it to lock the entries and make the filing packet. You file in Pay.gov."],
    fields: [],
    flagged: flaggedLines.length > 0,
    chart: null,
    chartUnit: "",
    approveLabel: "Mark ready to close",
    rejectLabel: "Not yet",
    reports,
  };
}

/** Applies a person's edits to a draft's parameters, checking each value against its field. */
export function applyEdits(d: Draft, view: DraftView, values: Record<string, string>): Record<string, unknown> {
  const next = { ...d.params };
  for (const f of view.fields) {
    const raw = values[f.key];
    if (raw === undefined || raw === "") continue;
    const v = Number(raw);
    if (!Number.isFinite(v) || v < f.min || v > f.max) throw new InvalidEntry(`${f.label} must be between ${f.min} and ${f.max}.`);
    if (d.agent === "capture" && f.key.startsWith("price")) {
      const n = Number(f.key.slice(5));
      const lines = [...((next.lines as BillLine[]) ?? [])];
      lines[n] = { ...lines[n], unitCents: Math.round(v * 100) };
      next.lines = lines;
    } else {
      next[f.key] = d.agent === "reconciler" ? Math.round(v) : v;
    }
  }
  return next;
}

/** The ledger events an approved draft posts. Close posts none; it marks the month ready. */
export function proposalEvents(d: Draft, i: AgentInputs, ids: () => string): NewEvent[] {
  if (d.agent === "reconciler") {
    const s = i.plant.skus.find((x) => x.id === d.params.skuId);
    if (!s) throw new InvalidEntry("That product no longer exists.");
    return [
      removalEvent({
        id: ids(),
        facilityId: d.facilityId,
        at: new Date(`${String(d.params.soldOn)}T20:00:00.000Z`),
        sku: s,
        units: Number(d.params.units),
        channel: "tasting room",
        note: "Matched to point-of-sale sales by Reconciler",
      }),
    ];
  }
  if (d.agent === "capture") {
    const bill = i.bills.find((b) => b.id === d.params.billId);
    const lines = (d.params.lines as BillLine[]) ?? [];
    return [
      {
        id: ids(),
        facilityId: d.facilityId,
        type: "received",
        happenedAt: new Date(`${bill?.billedOn ?? d.month + "-01"}T12:00:00.000Z`),
        fromAccount: null,
        toAccount: null,
        fromHolder: null,
        toHolder: null,
        wineGallons: 0,
        proof: 0,
        proofGallons: 0,
        batchId: null,
        skuId: null,
        units: 0,
        note: `${bill?.supplier ?? "Supplier"} ${bill?.reference ?? ""}`.trim(),
        data: { supplier: bill?.supplier, reference: bill?.reference, lines, totalCents: lines.reduce((s, l) => s + l.qty * l.unitCents, 0) },
        reverses: null,
      },
    ];
  }
  if (d.agent === "warehouse") {
    const gauge = i.events.find((e) => e.id === d.params.gaugeId);
    if (!gauge) throw new InvalidEntry("The regauge behind this draft was reversed.");
    const book = Number(gauge.data?.bookProofGallons ?? 0);
    const bookWg = Number(gauge.data?.bookWineGallons ?? 0);
    const wg = Number(d.params.wineGallons);
    const pg = proofGallons(wg, Number(d.params.proof));
    const adj = adjustmentEvent({
      id: ids(),
      facilityId: d.facilityId,
      at: gauge.happenedAt,
      account: "storage",
      holderId: String(d.params.barrelId),
      wineGallons: wg - bookWg,
      proofGallons: pg - book,
      note: `Regauge of barrel ${String(gauge.data?.barrelNumber ?? "")}`,
      data: { gaugeId: gauge.id },
    });
    if (adj) return [adj];
    // A gauge that matches book still settles the reading, with a zero entry.
    return [
      {
        id: ids(),
        facilityId: d.facilityId,
        type: "gain",
        happenedAt: gauge.happenedAt,
        fromAccount: "loss",
        toAccount: "storage",
        fromHolder: null,
        toHolder: String(d.params.barrelId),
        wineGallons: 0,
        proof: 0,
        proofGallons: 0,
        batchId: null,
        skuId: null,
        units: 0,
        note: "Regauge matched book",
        data: { gaugeId: gauge.id },
        reverses: null,
      },
    ];
  }
  return [];
}

/** What the month-ready email says (brief 1, feature 2). */
export function monthReadyMail(i: { company: string; facility: string; month: string; reports: MonthReports; flagged: number; link: string }) {
  const excise = money(Math.round(i.reports.exciseDue * 100));
  const subject = `${monthLabel(i.month)} is ready to close at ${i.facility}`;
  const lines = [
    `${monthLabel(i.month)} is ready to close.`,
    `${i.flagged ? `${i.flagged} flagged line${i.flagged === 1 ? "" : "s"} to read. ` : "No flagged lines. "}Estimated excise ${excise}.`,
    `Approve and close it here: ${i.link}`,
    "Nothing is filed or paid until you file in Pay.gov.",
  ];
  return {
    subject,
    text: `${lines.join("\n\n")}\n\n${i.company}`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#211c16">${lines
      .map((l, n) => (n === 2 ? `<p><a href="${i.link}" style="display:inline-block;background:#a8481f;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Review and close ${monthLabel(i.month)}</a></p>` : `<p>${l}</p>`))
      .join("")}<p style="color:#6f6557">${i.company}</p></div>`,
  };
}

// ---------- inputs ----------
/** Reads a point-of-sale CSV with the header date,sku,units,channel. Unknown products are reported, not guessed. */
export function parsePosCsv(csv: string, skuCodes: Map<string, string>): { rows: { soldOn: string; skuId: string; units: number; channel: string }[]; problems: string[] } {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new InvalidEntry("The file is empty.");
  const head = lines[0].toLowerCase().split(",").map((h) => h.trim());
  const col = (n: string) => head.indexOf(n);
  if (col("date") < 0 || col("sku") < 0 || col("units") < 0) throw new InvalidEntry("The first line must name the columns: date,sku,units,channel");
  const rows: { soldOn: string; skuId: string; units: number; channel: string }[] = [];
  const problems: string[] = [];
  lines.slice(1).forEach((l, n) => {
    const c = l.split(",").map((x) => x.trim());
    const date = c[col("date")];
    const code = (c[col("sku")] ?? "").toUpperCase();
    const units = Number(c[col("units")]);
    const skuId = skuCodes.get(code);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) problems.push(`Line ${n + 2}: the date should look like 2026-11-21.`);
    else if (!skuId) problems.push(`Line ${n + 2}: no product with code ${code || "(blank)"}.`);
    else if (!Number.isInteger(units) || units <= 0) problems.push(`Line ${n + 2}: units should be a whole number.`);
    else rows.push({ soldOn: date, skuId, units, channel: (col("channel") >= 0 && c[col("channel")]) || "tasting room" });
  });
  return { rows, problems };
}

/** Reads supplier invoice lines typed as "item, qty, unit, unit price[, account]". */
export function parseBillLines(text: string): BillLine[] {
  const out: BillLine[] = [];
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((l, n) => {
      const [item, qty, unit, price, account] = l.split(",").map((x) => x.trim());
      const q = Number(qty);
      const p = Number((price ?? "").replace(/[$,]/g, ""));
      if (!item || !Number.isFinite(q) || q <= 0 || !Number.isFinite(p) || p < 0) throw new InvalidEntry(`Line ${n + 1} should read: item, qty, unit, unit price (for example "Malted barley, 40, bag, 34.50").`);
      out.push({ item, qty: q, unit: unit || "each", unitCents: Math.round(p * 100), ...(account ? { account } : {}) });
    });
  if (!out.length) throw new InvalidEntry("Add at least one line.");
  return out;
}
