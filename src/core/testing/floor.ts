import type { Period } from "../close/model";
import type { PeriodReader } from "../close/queries";
import type { Actor } from "../floor/commands";
import type { EntryKind, Field, FloorEntry } from "../floor/model/entries";
import type { EntryReceipts } from "../floor/ports";
import type { LedgerEvent } from "../ledger/model";
import type { EventLog } from "../ledger/ports";
import type { LedgerReader } from "../ledger/queries";
import type { Batch } from "../plant/model";
import type { BatchLog } from "../plant/ports";
import type { Plant, PlantReader } from "../plant/queries";

/** A distillery in memory: its ledger, plant and closed months. Ids already there are skipped, as in D1. */
export class FakeDistillery implements EventLog, LedgerReader, BatchLog {
  events: LedgerEvent[] = [];
  periods: Period[] = [];
  /** Set to make the next ledger write fail, as when a request dies halfway. */
  failNextAppend = false;
  plant: Plant = {
    facilities: [{ id: "f1", orgId: "o1", name: "Still house", kind: "dsp", registry: null, location: null }],
    vessels: [
      { id: "fv1", orgId: "o1", facilityId: "f1", name: "FV-1", kind: "fermenter", capacityGal: 500 },
      { id: "r1", orgId: "o1", facilityId: "f1", name: "R-1", kind: "receiver", capacityGal: 300 },
      { id: "t1", orgId: "o1", facilityId: "f1", name: "T-1", kind: "proofing", capacityGal: 300 },
    ],
    barrels: ["b1", "b2"].map((id) => ({ id, orgId: "o1", facilityId: "f1", number: id.toUpperCase(), cooperage: null, sizeGal: 53, charLevel: null, rack: null })),
    batches: [],
    skus: [{ id: "s1", orgId: "o1", code: "BRB", name: "Bourbon", sizeMl: 750, proof: 90, priceCents: 5000, casePack: 6 }],
  };
  async append(events: LedgerEvent[]) {
    if (this.failNextAppend) {
      this.failNextAppend = false;
      throw new Error("connection lost");
    }
    for (const e of events) if (!this.events.some((x) => x.id === e.id)) this.events.push(e);
  }
  async start(batches: Batch[]) {
    for (const b of batches) if (!this.plant.batches.some((x) => x.id === b.id)) this.plant.batches.unshift(b);
  }
  async forOrg() {
    return [...this.events];
  }
  readonly plantReader: PlantReader = { forOrg: async () => ({ ...this.plant, batches: [...this.plant.batches] }) };
  readonly periodReader: PeriodReader = { forOrg: async () => this.periods };
  close(month: string) {
    this.periods.push({ id: month, orgId: "o1", facilityId: "f1", month, status: "closed", readyAt: null, closedAt: null, closedBy: null, packet: null, filedAt: null, confirmation: null });
  }
}

export class RecordingReceipts implements EntryReceipts {
  ok: string[] = [];
  reasons = new Map<string, string>();
  posted(id: string) {
    this.ok.push(id);
  }
  refused(id: string, reason: string) {
    this.reasons.set(id, reason);
  }
}

export const aWorker = (over: Partial<Actor> = {}): Actor => ({ orgId: "o1", userId: "u1", name: "Kai", role: "staff", ...over });

const FIELDS: Record<EntryKind, Record<string, string | string[]>> = {
  reading: { facilityId: "f1", vesselId: "fv1", gravity: "1.010", temp: "82" },
  mash: { facilityId: "f1", vesselId: "fv1", spirit: "Bourbon whiskey", gallons: "400" },
  still: { facilityId: "f1", hearts_wg: "100", hearts_proof: "130", hearts_to: "r1", heads_to: "r1", tails_to: "r1" },
  fill: { facilityId: "f1", fromVesselId: "r1", spirit: "Bourbon whiskey", wg: "50", proof: "120", barrelId: ["b1"] },
  regauge: { barrelId: "b1", wg: "49", proof: "119" },
  dump: { barrelId: "b1", intoVesselId: "t1" },
  toproc: { facilityId: "f1", fromVesselId: "r1", intoVesselId: "t1", wg: "10", proof: "120" },
  bottle: { facilityId: "f1", fromVesselId: "t1", skuId: "s1", units: "60" },
  remove: { facilityId: "f1", skuId: "s1", units: "12", channel: "samples" },
  loss: { facilityId: "f1", holderId: "r1", account: "production", pg: "2", note: "Hose leak" },
};

/** A submitted floor form with sensible values. `fields` replaces or adds some. */
export function anEntry(id: string, kind: EntryKind, fields: Record<string, string | string[]> = {}, over: Partial<FloorEntry> = {}): FloorEntry {
  return {
    id,
    orgId: "o1",
    kind,
    fields: Object.entries({ ...FIELDS[kind], ...fields }).flatMap(([k, v]) => [v].flat().map((x): Field => [k, x])),
    madeAt: "2026-12-24T20:00:00.000Z",
    localDate: "2026-12-24",
    ...over,
  };
}
