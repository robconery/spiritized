/**
 * The ledger: one append-only record of everything that happened at a distillery.
 * Account balances, what is in each tank and barrel, the TTB report lines and the
 * excise are all computed here from the event list, every time. Nothing is a stored total.
 *
 * Units: wine gallons, proof and proof gallons, the units every TTB form uses (D-012).
 * Proof gallons = wine gallons x proof / 100. Gauging is taken as true proof (corrected
 * for temperature by the person gauging) until the TTB table data lands.
 */

export const ACCOUNTS = ["production", "storage", "processing"] as const;
export type BondAccount = (typeof ACCOUNTS)[number];
/** Where spirit can sit or go. `outside` is where production and opening balances come from. */
export type Account = BondAccount | "taxpaid" | "loss" | "outside";

export const EVENT_TYPES = [
  "opening",
  "mashed",
  "reading",
  "distilled",
  "barrel_filled",
  "gauged",
  "loss",
  "gain",
  "barrel_dumped",
  "to_processing",
  "bottled",
  "removed_taxpaid",
  "received",
  "reversal",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export type Actor = "person" | "agent" | "import";

export type LedgerEvent = {
  id: string;
  orgId: string;
  facilityId: string;
  type: EventType;
  happenedAt: Date;
  recordedAt: Date;
  recordedBy: string;
  actor: Actor;
  fromAccount: Account | null;
  toAccount: Account | null;
  fromHolder: string | null;
  toHolder: string | null;
  wineGallons: number;
  proof: number;
  proofGallons: number;
  batchId: string | null;
  skuId: string | null;
  units: number;
  note: string | null;
  data: Record<string, unknown> | null;
  reverses: string | null;
  draftId: string | null;
};

/** What a person, agent or import asks to record. The command fills in the rest. */
export type NewEvent = Omit<LedgerEvent, "orgId" | "recordedAt" | "recordedBy" | "actor" | "draftId"> & { draftId?: string | null };

// ---------- errors ----------
export class InvalidEntry extends Error {}
export class PeriodClosed extends Error {}
export class NotYours extends Error {}

// ---------- units ----------
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const round1 = (n: number) => Math.round(n * 10) / 10;

/** Proof gallons from wine gallons and true proof. */
export function proofGallons(wineGallons: number, proof: number): number {
  return round2((wineGallons * proof) / 100);
}

const ML_PER_GALLON = 3785.411784;
/** Wine gallons in `units` bottles of `sizeMl`. */
export function bottleWineGallons(sizeMl: number, units: number): number {
  return (sizeMl * units) / ML_PER_GALLON;
}
export function bottleProofGallons(sizeMl: number, proof: number, units: number): number {
  return round2((bottleWineGallons(sizeMl, units) * proof) / 100);
}

/** Checks a gauge a person typed. Throws InvalidEntry with a plain reason. */
export function checkGauge(wineGallons: number, proof: number) {
  if (!Number.isFinite(wineGallons) || wineGallons <= 0) throw new InvalidEntry("Wine gallons must be more than zero.");
  if (wineGallons > 100_000) throw new InvalidEntry("That is more than 100,000 wine gallons. Check the number.");
  if (!Number.isFinite(proof) || proof <= 0 || proof > 200) throw new InvalidEntry("Proof must be between 0 and 200.");
}

// ---------- months ----------
/** "2026-11" for a date, in UTC. */
export const monthOf = (d: Date) => d.toISOString().slice(0, 7);
export function monthStart(month: string): Date {
  return new Date(`${month}-01T00:00:00.000Z`);
}
export function nextMonth(month: string): string {
  const d = monthStart(month);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return monthOf(d);
}
export function prevMonth(month: string): string {
  const d = monthStart(month);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return monthOf(d);
}
export function monthLabel(month: string, style: "long" | "short" = "long"): string {
  return monthStart(month).toLocaleDateString("en-US", { month: style, year: "numeric", timeZone: "UTC" });
}
/** TTB operations reports for a month are due on the 15th of the next month. */
export function dueDate(month: string): Date {
  return new Date(`${nextMonth(month)}-15T23:59:59.000Z`);
}
/** Whole days from `now` to the due date; negative when late. */
export function daysUntilDue(month: string, now: Date): number {
  const due = dueDate(month);
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dueDay = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate()));
  return Math.round((dueDay.getTime() - today.getTime()) / 86_400_000);
}

// ---------- reversals ----------
/** The reversal of an event: same quantities, from and to swapped. The original stays. */
export function reversalOf(original: LedgerEvent, id: string, happenedAt: Date): NewEvent {
  if (original.type === "reversal") throw new InvalidEntry("A reversal can't be reversed. Record the entry again instead.");
  return {
    id,
    facilityId: original.facilityId,
    type: "reversal",
    happenedAt,
    fromAccount: original.toAccount,
    toAccount: original.fromAccount,
    fromHolder: original.toHolder,
    toHolder: original.fromHolder,
    wineGallons: original.wineGallons,
    proof: original.proof,
    proofGallons: original.proofGallons,
    batchId: original.batchId,
    skuId: original.skuId,
    units: -original.units,
    note: `Reverses ${label(original.type).toLowerCase()}`,
    data: { originalType: original.type },
    reverses: original.id,
  };
}

/** Ids of events that a later reversal undid. */
export function reversedIds(events: LedgerEvent[]): Set<string> {
  return new Set(events.filter((e) => e.reverses).map((e) => e.reverses as string));
}

// ---------- labels ----------
const LABELS: Record<EventType, string> = {
  opening: "Opening balance",
  mashed: "Mash started",
  reading: "Reading",
  distilled: "Still run cut",
  barrel_filled: "Barrel filled",
  gauged: "Barrel regauged",
  loss: "Loss",
  gain: "Gain",
  barrel_dumped: "Barrel dumped",
  to_processing: "Moved to processing",
  bottled: "Bottled",
  removed_taxpaid: "Removed taxpaid",
  received: "Materials received",
  reversal: "Reversal",
};
export const label = (t: EventType) => LABELS[t] ?? t;

export const ACCOUNT_LABELS: Record<Account, string> = {
  production: "Production",
  storage: "Storage",
  processing: "Processing",
  taxpaid: "Removed taxpaid",
  loss: "Losses",
  outside: "Produced",
};

// ---------- balances ----------
export type Balances = Record<BondAccount, number>;

const inWindow = (e: LedgerEvent, before?: Date, from?: Date) => (!before || e.happenedAt < before) && (!from || e.happenedAt >= from);

/** Proof gallons in each bond account, from every event before `before` (all events when omitted). */
export function balances(events: LedgerEvent[], before?: Date): Balances {
  const b: Balances = { production: 0, storage: 0, processing: 0 };
  for (const e of events) {
    if (!inWindow(e, before)) continue;
    if (e.toAccount && e.toAccount in b) b[e.toAccount as BondAccount] += e.proofGallons;
    if (e.fromAccount && e.fromAccount in b) b[e.fromAccount as BondAccount] -= e.proofGallons;
  }
  return { production: round2(b.production), storage: round2(b.storage), processing: round2(b.processing) };
}

export type HolderContents = { wineGallons: number; proofGallons: number; lastAt: Date | null; events: number };

/** What is in each tank and barrel: wine gallons and proof gallons in, minus out. */
export function holderContents(events: LedgerEvent[]): Map<string, HolderContents> {
  const m = new Map<string, HolderContents>();
  const at = (id: string) => {
    let c = m.get(id);
    if (!c) m.set(id, (c = { wineGallons: 0, proofGallons: 0, lastAt: null, events: 0 }));
    return c;
  };
  for (const e of events) {
    if (e.toHolder) {
      const c = at(e.toHolder);
      c.wineGallons += e.wineGallons;
      c.proofGallons += e.proofGallons;
      c.events++;
      if (!c.lastAt || e.happenedAt > c.lastAt) c.lastAt = e.happenedAt;
    }
    if (e.fromHolder) {
      const c = at(e.fromHolder);
      c.wineGallons -= e.wineGallons;
      c.proofGallons -= e.proofGallons;
      c.events++;
      if (!c.lastAt || e.happenedAt > c.lastAt) c.lastAt = e.happenedAt;
    }
  }
  for (const c of m.values()) {
    c.wineGallons = round2(c.wineGallons);
    c.proofGallons = round2(c.proofGallons);
  }
  return m;
}

/** Proof of what is in a holder, from its contents. */
export function contentsProof(c: HolderContents | undefined): number {
  if (!c || c.wineGallons <= 0.005) return 0;
  return round1((c.proofGallons / c.wineGallons) * 100);
}

// ---------- barrels ----------
export type BarrelInfo = { id: string; number: string; facilityId: string; cooperage: string | null; sizeGal: number; charLevel: string | null; rack: string | null };

export type BarrelState = BarrelInfo & {
  status: "empty" | "aging";
  spirit: string | null;
  filledAt: Date | null;
  entryProof: number | null;
  entryProofGallons: number;
  wineGallons: number;
  proofGallons: number;
  proof: number;
  lastGaugedAt: Date | null;
  /** Gauge readings waiting for a person to accept the difference. */
  pendingGauge: boolean;
  ageDays: number;
};

/** Every barrel with what is in it now, its fill and its age. */
export function barrelStates(barrels: BarrelInfo[], events: LedgerEvent[], now: Date): BarrelState[] {
  const contents = holderContents(events);
  const undone = reversedIds(events);
  const live = events.filter((e) => !undone.has(e.id) && e.type !== "reversal").sort((a, b) => a.happenedAt.getTime() - b.happenedAt.getTime());
  return barrels.map((b) => {
    const c = contents.get(b.id);
    const mine = live.filter((e) => e.toHolder === b.id || e.fromHolder === b.id || (e.type === "gauged" && e.data?.barrelId === b.id));
    const lastFill = [...mine].reverse().find((e) => e.type === "barrel_filled" || (e.type === "opening" && e.toHolder === b.id));
    const lastGauge = [...mine].reverse().find((e) => e.type === "gauged");
    const settled = new Set(live.filter((e) => e.data?.gaugeId).map((e) => e.data?.gaugeId as string));
    const pg = c?.proofGallons ?? 0;
    const aging = pg > 0.05;
    const filledAt = aging && lastFill ? ((lastFill.data?.filledAt as string | undefined) ? new Date(lastFill.data?.filledAt as string) : lastFill.happenedAt) : null;
    return {
      ...b,
      status: aging ? "aging" : "empty",
      spirit: aging ? ((lastFill?.data?.spirit as string | undefined) ?? null) : null,
      filledAt,
      // An imported barrel opens with what is in it now and carries its entry gauge along.
      entryProof: aging && lastFill ? ((lastFill.data?.entryProof as number | undefined) ?? lastFill.proof) : null,
      entryProofGallons: aging && lastFill ? ((lastFill.data?.entryProofGallons as number | undefined) ?? lastFill.proofGallons) : 0,
      wineGallons: c?.wineGallons ?? 0,
      proofGallons: pg,
      proof: contentsProof(c),
      lastGaugedAt: lastGauge?.happenedAt ?? null,
      pendingGauge: Boolean(lastGauge && aging && !settled.has(lastGauge.id) && !undone.has(lastGauge.id)),
      ageDays: filledAt ? Math.floor((now.getTime() - filledAt.getTime()) / 86_400_000) : 0,
    };
  });
}

/** Barrels that reach a whole number of years old in `month` (for example two years, the minimum for "straight"). */
export function turningThisMonth(barrels: BarrelState[], month: string): { barrel: BarrelState; years: number }[] {
  const out: { barrel: BarrelState; years: number }[] = [];
  for (const b of barrels) {
    if (!b.filledAt) continue;
    const fillMonth = monthOf(b.filledAt);
    const [fy, fm] = fillMonth.split("-").map(Number);
    const [y, m] = month.split("-").map(Number);
    if (fm === m && y > fy) out.push({ barrel: b, years: y - fy });
  }
  return out.sort((a, b) => b.years - a.years);
}

/** Human age: "2 yr 3 mo", "5 mo", "12 days". */
export function ageLabel(days: number): string {
  if (days < 45) return `${days} days`;
  const months = Math.floor(days / 30.44);
  const y = Math.floor(months / 12);
  const mo = months % 12;
  return y ? `${y} yr${mo ? ` ${mo} mo` : ""}` : `${mo} mo`;
}

// ---------- exceptions ----------
export type LedgerException = { kind: "negative-holder" | "negative-account"; message: string; holder?: string };

/** Breaks in conservation: a tank, barrel or account holding less than nothing. Work continues; close waits. */
export function exceptions(events: LedgerEvent[], names: Map<string, string>): LedgerException[] {
  const out: LedgerException[] = [];
  for (const [id, c] of holderContents(events)) {
    if (c.proofGallons < -0.05) out.push({ kind: "negative-holder", holder: id, message: `${names.get(id) ?? "A vessel"} shows ${c.proofGallons.toFixed(2)} PG. More left it than went in.` });
  }
  const b = balances(events);
  for (const a of ACCOUNTS) if (b[a] < -0.05) out.push({ kind: "negative-account", message: `The ${a} account shows ${b[a].toFixed(2)} PG.` });
  return out;
}

// ---------- case goods ----------
/** The holder id for bottled stock of one product at one facility. */
export const casesHolder = (facilityId: string, skuId: string) => `cases:${facilityId}:${skuId}`;

/** Bottles on hand by facility and product: bottled in, minus removed. */
export function caseGoods(events: LedgerEvent[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of events) {
    if (!e.skuId) continue;
    const t = e.type === "reversal" ? ((e.data?.originalType as string) ?? "") : e.type;
    const sign = e.type === "reversal" ? -1 : 1;
    const units = Math.abs(e.units) * sign;
    if (t === "bottled" || (t === "opening" && e.toHolder?.startsWith("cases:"))) {
      const k = casesHolder(e.facilityId, e.skuId);
      m.set(k, (m.get(k) ?? 0) + units);
    } else if (t === "removed_taxpaid") {
      const k = casesHolder(e.facilityId, e.skuId);
      m.set(k, (m.get(k) ?? 0) - units);
    }
  }
  return m;
}
