/**
 * Floor entries: one submitted floor form, as the phone keeps it and the server posts it.
 * The phone sends plain name/value fields. What they mean is decided here, on the server,
 * so a new field on a form needs no change on the phone.
 */
import { isLocked, statusOf, type Period } from "../../close/model";
import { InvalidEntry, type LedgerEvent, type NewEvent, PeriodClosed, barrelStates, holderContents, monthLabel, monthOf } from "../../ledger/model";
import type { Batch } from "../../plant/model";
import { newMash } from "../../plant/model";
import type { Plant } from "../../plant/queries";
import { type Cut, bottleEvents, dumpEvents, fillEvents, gaugeEvent, happenedAt, lossEvent, readingEvent, removalEvent, stillRunEvents, toProcessingEvent } from "../model";

export const ENTRY_KINDS = ["reading", "mash", "still", "fill", "regauge", "dump", "toproc", "bottle", "remove", "loss"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export type Field = [name: string, value: string];
export type FloorEntry = {
  /** Made on the phone. The ledger event ids come from it, so sending an entry twice records it once. */
  id: string;
  orgId: string;
  kind: EntryKind;
  fields: Field[];
  /** The phone's clock when the form was submitted (ISO). */
  madeAt: string;
  /** The calendar day on the phone then, "2026-12-25". */
  localDate: string;
};

/** The company as the entries see it. Each posted entry changes it for the next one. */
export type FloorBook = { plant: Plant; events: LedgerEvent[]; periods: Period[]; now: Date };
export type Posting = { batch: Batch | null; events: NewEvent[] };

// ---------- ids ----------
/** The entry a ledger event came from. */
export const entryIdOf = (eventId: string) => eventId.split(":")[0];
/** The batch a mash entry starts. The phone uses it too, to run the still on a mash it hasn't sent yet. */
export const batchIdOf = (entryId: string) => `m_${entryId}`;

/**
 * Gives an entry's events ids that come out the same on every try. A gain or loss posted next to
 * the main events has its own name, so an adjustment that is there on one try and gone on the
 * next never moves the others along.
 */
export function withEntryIds(entryId: string, events: NewEvent[]): NewEvent[] {
  let n = 0;
  return events.map((e) => ({ ...e, id: `${entryId}:${e.type === "gain" || e.type === "loss" ? "adj" : n++}` }));
}

// ---------- time ----------
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const OLDEST = Date.parse("2020-01-01T00:00:00Z");

/**
 * When the work happened. With no date picked, or today's, it is the moment the form was
 * submitted on the phone. An earlier date is noon that day. Never later than the server's now:
 * work can't happen after it arrives, so a phone clock that runs fast is pulled back.
 */
export function entryTime(e: Pick<FloorEntry, "madeAt" | "localDate">, picked: string | null, now: Date): Date {
  const made = new Date(e.madeAt);
  if (picked && picked !== e.localDate) {
    if (DATE.test(picked) && picked > e.localDate) throw new InvalidEntry("That date is in the future.");
    const at = DATE.test(picked) ? new Date(`${picked}T12:00:00.000Z`) : happenedAt(picked, now);
    if (Number.isNaN(at.getTime())) throw new InvalidEntry("That date doesn't look right.");
    return at > now ? now : at;
  }
  if (Number.isNaN(made.getTime()) || made.getTime() < OLDEST) throw new InvalidEntry("The phone's clock was wrong when this was logged. Log it again with the right date.");
  return made > now ? now : made;
}

// ---------- fields ----------
type Form = { text(name: string): string; opt(name: string): string | null; all(name: string): string[]; num(name: string, what: string): number; optNum(name: string, what: string): number | null };

function read(fields: Field[]): Form {
  const text = (name: string) => (fields.find(([k]) => k === name)?.[1] ?? "").trim();
  const optNum = (name: string, what: string) => {
    const v = text(name).replace(/,/g, "");
    if (!v) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) throw new InvalidEntry(`${what} must be a number.`);
    return n;
  };
  return {
    text,
    opt: (name) => text(name) || null,
    all: (name) => fields.filter(([k]) => k === name).map(([, v]) => v),
    num: (name, what) => optNum(name, what) ?? NaN, // the builders say what is missing
    optNum,
  };
}

/** The gauge on a form. The one place that turns gauge fields into wine gallons and true proof. */
function gaugeOf(f: Form): { wineGallons: number; proof: number } {
  return { wineGallons: f.num("wg", "Wine gallons"), proof: f.num("proof", "Proof") };
}

// ---------- posting ----------
/** Turns one entry into the batch and ledger events it records. Throws a plain reason when it can't. */
export function postingFor(entry: FloorEntry, who: { name: string }, book: FloorBook): Posting {
  const f = read(entry.fields);
  const { plant, events, now } = book;
  const at = entryTime(entry, f.opt("at"), now);
  let n = 0;
  const ids = () => `${n++}`;
  const id = "0";
  const facility = () => {
    const wanted = f.text("facilityId");
    if (!plant.facilities.some((x) => x.id === wanted)) throw new InvalidEntry("Pick one of your facilities.");
    return wanted;
  };
  const vessel = (name: string) => {
    const wanted = f.text(name);
    if (wanted && !plant.vessels.some((v) => v.id === wanted)) throw new InvalidEntry("That tank isn't part of this company.");
    return wanted;
  };
  const barrel = () => {
    const [b] = barrelStates(plant.barrels.filter((x) => x.id === f.text("barrelId")), events, now);
    if (!b) throw new InvalidEntry("Pick a barrel.");
    return b;
  };
  const product = () => {
    const sku = plant.skus.find((s) => s.id === f.text("skuId"));
    if (!sku) throw new InvalidEntry("Pick a product.");
    return sku;
  };
  const post = (out: NewEvent[], batch: Batch | null = null): Posting => ({ batch, events: withEntryIds(entry.id, out) });

  switch (entry.kind) {
    case "mash": {
      const { batch, event } = newMash({
        id: batchIdOf(entry.id),
        eventId: id,
        plant,
        facilityId: facility(),
        vesselId: vessel("vesselId"),
        spirit: f.text("spirit"),
        recipe: f.opt("recipe"),
        gallons: f.num("gallons", "Gallons"),
        gravity: f.optNum("gravity", "Gravity"),
        at,
        by: who.name,
      });
      return post([event], batch);
    }
    case "reading": {
      const vesselId = vessel("vesselId");
      if (!vesselId) throw new InvalidEntry("Pick a fermenter.");
      return post([
        readingEvent({
          id,
          facilityId: facility(),
          at,
          vesselId,
          batchId: f.opt("batchId") ?? batchAt(plant.batches, vesselId, at)?.id ?? null,
          gravity: f.optNum("gravity", "Gravity"),
          tempF: f.optNum("temp", "Temperature"),
          abv: f.optNum("abv", "ABV"),
          ph: f.optNum("ph", "pH"),
          note: f.opt("note"),
        }),
      ]);
    }
    case "still": {
      const cuts: Cut[] = (["heads", "hearts", "tails"] as const).map((cut) => ({
        cut,
        wineGallons: f.optNum(`${cut}_wg`, "Wine gallons") ?? 0,
        proof: f.optNum(`${cut}_proof`, "Proof") ?? 0,
        receiverId: vessel(`${cut}_to`),
      }));
      const batchId = f.opt("batchId");
      const batch = plant.batches.find((b) => b.id === batchId);
      if (batchId && !batch) throw new InvalidEntry("The mash this run came from isn't recorded yet. Sort that entry out first, then try this one again.");
      return post(stillRunEvents({ ids, facilityId: facility(), at, batchId, stillId: vessel("stillId") || null, spirit: batch?.spirit ?? (f.text("spirit") || "Spirit"), cuts }));
    }
    case "fill": {
      const chosen = new Set(f.all("barrelId"));
      const barrels = barrelStates(plant.barrels.filter((b) => chosen.has(b.id)), events, now);
      if (barrels.length < chosen.size) throw new InvalidEntry("One of those barrels isn't part of this company.");
      const g = gaugeOf(f);
      return post(fillEvents({ ids, facilityId: facility(), at, barrels, fromVesselId: vessel("fromVesselId"), wineGallonsEach: g.wineGallons, proof: g.proof, spirit: f.text("spirit") }));
    }
    case "regauge": {
      const b = barrel();
      return post([gaugeEvent({ id, facilityId: b.facilityId, at, barrel: b, ...gaugeOf(f) })]);
    }
    case "dump": {
      const b = barrel();
      const g = gaugeOf(f);
      return post(dumpEvents({ ids, facilityId: b.facilityId, at, barrel: b, intoVesselId: vessel("intoVesselId"), gauge: g.wineGallons && g.proof ? g : null }));
    }
    case "toproc":
      return post([toProcessingEvent({ id, facilityId: facility(), at, fromVesselId: vessel("fromVesselId"), intoVesselId: vessel("intoVesselId"), ...gaugeOf(f) })]);
    case "bottle": {
      const tankId = vessel("fromVesselId");
      return post(bottleEvents({ ids, facilityId: facility(), at, fromVesselId: tankId, sku: product(), units: f.num("units", "Bottles"), tank: holderContents(events).get(tankId), lossProofGallons: f.optNum("loss", "Bottling loss") }));
    }
    case "remove":
      return post([removalEvent({ id, facilityId: facility(), at, sku: product(), units: f.num("units", "Bottles"), channel: f.text("channel") || "tasting room", note: f.opt("note") })]);
    case "loss": {
      const account = f.text("account") || "production";
      if (account !== "production" && account !== "storage" && account !== "processing") throw new InvalidEntry("Pick an account.");
      return post([lossEvent({ id, facilityId: facility(), at, account, holderId: vessel("holderId") || null, proofGallons: f.num("pg", "Proof gallons"), note: f.text("note") })]);
    }
  }
}

/** The batch that was in a fermenter at a moment: the last one started by then, else the newest. */
function batchAt(batches: Batch[], vesselId: string, at: Date): Batch | undefined {
  const mine = batches.filter((b) => b.vesselId === vesselId).sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  return mine.find((b) => b.startedAt <= at) ?? mine[0];
}

/** Refuses events at another company's facility or dated in a closed month. */
export function checkPostable(events: NewEvent[], plant: Plant, periods: Period[]) {
  for (const e of events) {
    if (!plant.facilities.some((f) => f.id === e.facilityId)) throw new InvalidEntry("That facility isn't part of this company.");
    if (isLocked(statusOf(periods, e.facilityId, monthOf(e.happenedAt))))
      throw new PeriodClosed(`${monthLabel(monthOf(e.happenedAt))} is closed. Date the entry in the open month; it posts as a prior-period adjustment.`);
  }
}
