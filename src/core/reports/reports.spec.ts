import { describe, expect, it } from "vitest";
import { type LedgerEvent, type NewEvent, casesHolder, proofGallons, reversalOf } from "../ledger/model";
import { bottleEvents, fillEvents, lossEvent, mashEvent, openingEvent, removalEvent, stillRunEvents, toProcessingEvent, dumpEvents } from "../floor/model";
import { barrelStates } from "../ledger/model";
import { MAPPING, type ReportId, monthReports, packetFields } from "./model";

const F = "f1";
let n = 0;
const ids = () => `e${++n}`;
const day = (d: string) => new Date(`${d}T12:00:00Z`);
const post = (events: NewEvent[]): LedgerEvent[] => events.map((e) => ({ ...e, orgId: "o1", recordedAt: e.happenedAt, recordedBy: "Grant", actor: "person", draftId: null }));
const barrel = (id: string) => ({ id, number: id, facilityId: F, cooperage: null, sizeGal: 53, charLevel: null, rack: null });
const sku = { id: "s1", orgId: "o1", code: "B", name: "Bourbon", sizeMl: 750, proof: 90, priceCents: 0, casePack: 6 };

/**
 * One hand-worked month, March 2026. Opening on March 1: barrel OLD, 50 WG at 120 (60.00 PG).
 * A bourbon run makes 80 WG at 140 (112.00 PG); 50 WG at 125 goes into barrel NEW (62.50 PG) and
 * 20 WG at 140 straight to the proofing tank (28.00 PG); 21.50 PG stays in the receiver.
 * OLD is dumped with a gauge of 48 WG at 120 (57.60 PG), a 2.40 PG loss. 100 bottles are filled.
 */
function march() {
  n = 0;
  const events: LedgerEvent[] = [];
  const go = (e: NewEvent[] | NewEvent) => events.push(...post(Array.isArray(e) ? e : [e]));
  const state = (id: string) => barrelStates([barrel("OLD"), barrel("NEW")], events, day("2026-03-31")).find((b) => b.id === id) as ReturnType<typeof barrelStates>[number];
  go(openingEvent({ id: ids(), facilityId: F, at: day("2026-03-01"), account: "storage", holderId: "OLD", wineGallons: 50, proof: 120, data: { spirit: "Bourbon whiskey" } }));
  go(mashEvent({ id: ids(), facilityId: F, at: day("2026-03-02"), batchId: "m1", vesselId: "fv", gallons: 500, gravity: 1.07, recipe: null, spirit: "Bourbon whiskey", materials: { corn: 700, malt: 100 } }));
  go(stillRunEvents({ ids, facilityId: F, at: day("2026-03-08"), batchId: "m1", stillId: null, spirit: "Bourbon whiskey", cuts: [{ cut: "hearts", wineGallons: 80, proof: 140, receiverId: "rx" }] }));
  go(fillEvents({ ids, facilityId: F, at: day("2026-03-09"), barrels: [state("NEW")], fromVesselId: "rx", wineGallonsEach: 50, proof: 125, spirit: "Bourbon whiskey" }));
  go(toProcessingEvent({ id: ids(), facilityId: F, at: day("2026-03-10"), fromVesselId: "rx", intoVesselId: "pt", wineGallons: 20, proof: 140 }));
  go(dumpEvents({ ids, facilityId: F, at: day("2026-03-12"), barrel: state("OLD"), intoVesselId: "pt", gauge: { wineGallons: 48, proof: 120 } }));
  go(bottleEvents({ ids, facilityId: F, at: day("2026-03-15"), fromVesselId: "pt", sku, units: 100, tank: undefined, lossProofGallons: 1.5 }));
  go(removalEvent({ id: ids(), facilityId: F, at: day("2026-03-20"), sku, units: 60, channel: "distributor", note: null }));
  return events;
}
const bottlePg = (units: number) => Math.round(((750 * units) / 3785.411784) * 0.9 * 100) / 100;
const lineOf = (events: LedgerEvent[], form: ReportId, no: string, part?: string, month = "2026-03") => {
  const found = monthReports(events, F, month).reports.find((r) => r.id === form)?.lines.find((l) => l.no === no && (!part || l.part === part));
  if (!found) throw new Error(`${form} has no line ${no}`);
  return found;
};

describe("a hand-worked March on the TTB forms", () => {
  const events = march();
  it.each([
    ["5110.40", "9", "I", 28],
    ["5110.40", "11", "I", 62.5],
    ["5110.40", "14", "I", 90.5],
    ["5110.40", "17(b)", "I", 21.5],
    ["5110.40", "1", "III", 90.5],
    ["5110.40", "1", "VI", 700],
    ["5110.40", "3", "VI", 100],
    ["5110.11", "1", "I", 60],
    ["5110.11", "2", "I", 62.5],
    ["5110.11", "6", "I", 122.5],
    ["5110.11", "17", "I", 57.6],
    ["5110.11", "22", "I", 2.4],
    ["5110.11", "23", "I", 62.5],
    ["5110.11", "24", "I", 122.5],
    ["5110.28", "2", "I", 85.6],
    ["5110.28", "9", "I", bottlePg(100)],
    ["5110.28", "24", "I", 1.5],
    ["5110.28", "28", "II", bottlePg(100)],
    ["5110.28", "33", "II", bottlePg(60)],
    ["5110.28", "55", "IV", 86],
    ["5110.28", "67", "IV", 86],
  ] as const)("then %s line %s (part %s) is %d", (form, no, part, value) => {
    expect(lineOf(events, form, no, part).value).toBeCloseTo(value, 2);
  });
  it("then every report balances", () => {
    expect(monthReports(events, F, "2026-03").reports.map((r) => r.balanced)).toEqual([true, true, true, true]);
  });
  it("then bourbon under 160 sits in column (b)", () => {
    expect(lineOf(events, "5110.11", "2").cells).toEqual([{ id: "b", label: "Whisky, 160° and under", value: 62.5, unit: "pg" }]);
  });
  it("then a first fill counts as new cooperage and spirits sent to a tank as deposited in tanks", () => {
    expect(lineOf(events, "5110.40", "1", "III").cells?.map((c) => [c.id, c.value])).toEqual([["b", 62.5], ["d", 28]]);
  });
  it("then the bottles show in whole wine gallons on Part IV", () => {
    expect(lineOf(events, "5110.28", "55").cells?.find((c) => c.id === "d")?.value).toBe(20);
  });
  it("then excise is $2.70 a proof gallon on line 9", () => {
    expect(lineOf(events, "5000.24", "9").value).toBe(Math.round(bottlePg(60) * 270) / 100);
  });
  it("then April opens with what March ended with", () => {
    expect(lineOf(events, "5110.11", "1", "I", "2026-04").value).toBe(lineOf(events, "5110.11", "23").value);
  });
  it("then April has no quarter-end inventory", () => {
    expect(lineOf(events, "5110.40", "17(b)", "I", "2026-04").value).toBe(0);
  });
  it("then line 14 adds up from its parts in the packet", () => {
    const boxes = packetFields(monthReports(events, F, "2026-03")).filter((f) => f.report === "5110.40" && f.no === "14");
    expect(boxes.map((f) => [f.column, f.value])).toEqual([["(b)", "90.50"], ["Total", "90.50"]]);
  });
});

describe("spirits over the form's proof lines", () => {
  const run = (spirit: string, proof: number) =>
    post([
      ...stillRunEvents({ ids, facilityId: F, at: day("2026-03-08"), batchId: null, stillId: null, spirit, cuts: [{ cut: "hearts", wineGallons: 50, proof, receiverId: "rx" }] }),
      toProcessingEvent({ id: ids(), facilityId: F, at: day("2026-03-09"), fromVesselId: "rx", intoVesselId: "pt", wineGallons: 50, proof }),
    ]);
  it.each([
    ["Bourbon whiskey", 158, "b"],
    ["Light whiskey", 172, "c"],
    ["Apple brandy", 150, "d"],
    ["Silver rum", 170, "f"],
    ["London dry gin", 180, "g"],
    ["Vodka", 191, "h"],
    ["Neutral spirits", 191, "i"],
    ["Neutral spirits", 185, "j"],
    ["Something new", 150, "k"],
  ])("given %s off the still at %d, then it is in column (%s)", (spirit, proof, column) => {
    expect(lineOf(run(spirit, proof), "5110.40", "9").cells?.map((c) => c.id)).toEqual([column]);
  });
});

describe("stock found after the ledger began", () => {
  it("then it is a gain on line 5, not on hand at the first of the month", () => {
    const events = [...march(), ...post([openingEvent({ id: ids(), facilityId: F, at: day("2026-04-10"), account: "storage", holderId: "LOST", wineGallons: 10, proof: 100, data: { spirit: "Rye whiskey" } })])];
    expect([lineOf(events, "5110.11", "1", "I", "2026-04").value, lineOf(events, "5110.11", "5", "I", "2026-04").value]).toEqual([62.5, 10]);
  });
});

describe("undoing last month's entry this month", () => {
  it("then the line says to amend the earlier report", () => {
    const events = march();
    const removal = events.find((e) => e.type === "removed_taxpaid") as LedgerEvent;
    const undone = [...events, ...post([reversalOf(removal, "rev", day("2026-04-02"))])];
    expect(lineOf(undone, "5110.28", "33", "II", "2026-04").flag).toMatch(/amend/);
  });
});

describe("broken bottles in the case-goods store", () => {
  it("then the loss is on line 44, not with bulk losses", () => {
    const events = [...march(), ...post([lossEvent({ id: ids(), facilityId: F, at: day("2026-03-25"), account: "processing", holderId: casesHolder(F, "s1"), proofGallons: proofGallons(1, 90), note: "Dropped a case" })])];
    expect(lineOf(events, "5110.28", "44").value).toBe(0.9);
  });
});

describe("the line mapping", () => {
  it("then nobody is named as its reviewer until a person reviews it", () => {
    expect(MAPPING.reviewedBy).toBeNull();
  });
});
