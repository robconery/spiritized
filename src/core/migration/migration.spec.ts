import { describe, expect, it } from "vitest";
import { monthReports } from "../reports/model";
import { type BarrelState, barrelStates } from "../ledger/model";
import type { Sku, Vessel } from "../plant/model";
import { type FileKind, type FileToPlan, type Filed, type Fixes, type PlanContext, compare, countPlan, guessKind, guessMapping, guessType, openingChecks, parseDelimited, planFile, quantityOf, readDate, readNumber, replay, resultOf, untyped, toTable } from "./model";

const vessels: Vessel[] = [
  { id: "v1", orgId: "o1", facilityId: "f1", name: "Proofing tank 1", kind: "proofing", capacityGal: 300 },
  { id: "v2", orgId: "o1", facilityId: "f1", name: "Spirit receiver", kind: "receiver", capacityGal: 200 },
];
const skus: Sku[] = [{ id: "s1", orgId: "o1", code: "BRB-750", name: "Kōloa Bourbon", sizeMl: 750, proof: 90, priceCents: 0, casePack: 6 }];
const file = (csv: string, kind?: FileKind, fixes: Fixes = {}): FileToPlan => {
  const table = toTable(parseDelimited(csv));
  const k = kind ?? guessKind(table.headers);
  return { id: `file-${k}`, kind: k, table, mapping: guessMapping(k, table.headers), types: {}, fixes };
};
const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ orgId: "o1", facilityId: "f1", month: "2026-03", vessels, skus, barrels: [], events: [], ...over });

describe("reading a spreadsheet", () => {
  it("then quoted commas, quotes and line breaks stay in their cell", () => {
    expect(parseDelimited('a,b\r\n"Ozark, MO","5"" band\nold"\r\n')).toEqual([["a", "b"], ["Ozark, MO", '5" band\nold']]);
  });
  it("then a title above the headings is skipped", () => {
    expect(toTable(parseDelimited("Barrel Inventory Report\nRun 12/1/2026\n\nBarrel #,Spirit,Fill Date\n1,Rye,1/2/2024")).headers).toEqual(["Barrel #", "Spirit", "Fill Date"]);
  });
  it("then tab-separated text pasted from Excel works", () => {
    expect(parseDelimited("Barrel\tProof\n12\t120.5")).toEqual([["Barrel", "Proof"], ["12", "120.5"]]);
  });
  it.each([
    ["1,053.5 gal", 1053.5],
    ["120°", 120],
    ["", null],
    ["n/a", null],
  ])("given %j, then the number is %j", (raw, n) => expect(readNumber(raw)).toBe(n));
  it("given words where a number should be, then it isn't a number", () => expect(readNumber("full")).toBeNaN());
  it.each([
    ["2024-03-09", "2024-03-09"],
    ["3/9/24", "2024-03-09"],
    ["03/09/2024 08:30", "2024-03-09"],
    ["Mar 9, 2024", "2024-03-09"],
    ["9-Mar-24", "2024-03-09"],
    ["45360", "2024-03-09"],
  ])("given the date %s, then it is %s", (raw, iso) => expect(readDate(raw)?.toISOString().slice(0, 10)).toBe(iso));
  it("given a day that doesn't exist, then it isn't a date", () => expect(readDate("2/30/2024")).toBeNull());
});

describe("guessing columns", () => {
  it("then a usual barrel sheet maps itself", () => {
    const h = ["Barrel #", "Spirit Type", "Date Filled", "Original WG", "Entry Proof", "Original PG", "Cooperage", "Char Level", "Location"];
    expect(guessMapping("barrels", h)).toEqual({ spirit: 1, filledOn: 2, entryWineGallons: 3, entryProof: 4, entryProofGallons: 5, cooperage: 6, charLevel: 7, rack: 8, number: 0 });
  });
  it.each([
    ["Barrel Fill", "barrel_filled"],
    ["Dump Barrel", "barrel_dumped"],
    ["Distillation Run", "distilled"],
    ["Packaging", "bottled"],
    ["Tax Determined Removal", "removed_taxpaid"],
    ["Gravity Reading", "ignore"],
    ["Zork", null],
  ])("given the old system's %j, then it is %j", (word, type) => expect(guessType(word)).toBe(type));
});

describe("amounts that have to agree", () => {
  it("then two of three give the third", () => expect(quantityOf(53, null, 63.6)).toEqual({ wineGallons: 53, proof: 120, proofGallons: 63.6 }));
  it("then three that disagree are refused with the sum", () => expect(quantityOf(53, 120, 70)).toMatch(/63\.60 proof gallons, but the file says 70\.00/));
});

const BARRELS = `Barrel,Spirit,Fill Date,Wine Gallons,Proof,Entry Proof,Entry WG,Cooperage,Rack
B-1,Bourbon,3/9/2024,50,121,120,53,Ozark,A-1
B-2,Bourbon,,50,121,120,53,Ozark,A-2
B-3,,3/9/2024,50,121,120,53,Ozark,A-3
B-4,Rye,3/9/2024,50,121,120,53,Ozark,A-4
B-4,Rye,3/9/2024,50,121,120,53,Ozark,A-5
B-5,Rye,3/9/2024,0,0,120,53,Ozark,A-6
Total,,,200,,,,,`;

describe("planning a barrel sheet", () => {
  const rows = planFile(file(BARRELS), ctx());
  it("then every row is in exactly one list", () => expect(countPlan(rows)).toEqual({ ready: 2, unmatched: 2, conflict: 2, skipped: 1 }));
  it("then a good row opens the barrel on the first of the month", () => expect(rows[0].events[0].happenedAt.toISOString()).toBe("2026-03-01T10:00:00.000Z"));
  it("then the barrel keeps its history", () => {
    const [b] = barrelStates(rows.flatMap((r) => (r.barrel ? [r.barrel] : [])), rows.flatMap((r) => r.events.map((e) => ({ ...e, orgId: "o1", recordedAt: e.happenedAt, recordedBy: "x", actor: "import" as const, draftId: null }))), new Date("2026-03-10T00:00:00Z"));
    expect([b.filledAt?.toISOString().slice(0, 10), b.entryProof, b.entryProofGallons, b.proofGallons, b.cooperage, b.rack]).toEqual(["2024-03-09", 120, 63.6, 60.5, "Ozark", "A-1"]);
  });
  it("then a missing fill date says so", () => expect(rows[1].reasons).toEqual(["No fill date, so its age can't be worked out."]));
  it("then typing the date in makes the row ready", () => expect(planFile(file(BARRELS, "barrels", { "2": { values: { filledOn: "3/9/2024" } } }), ctx())[1].state).toBe("ready"));
  it("then leaving one twin out makes the other ready", () => expect(planFile(file(BARRELS, "barrels", { "5": { skip: true } }), ctx())[3].state).toBe("ready"));
  it("then a barrel already holding spirits here is a conflict", () => {
    const full = { ...(rows[0].barrel as object), status: "aging", proofGallons: 60 } as BarrelState;
    expect(planFile(file(BARRELS), ctx({ barrels: [full] }))[0].state).toBe("conflict");
  });
});

describe("planning tanks and bottles", () => {
  const rows = planFile(file(`Tank,SKU,Spirit,Wine Gallons,Proof,Bottles,Cases,Bottles per case\nProofing Tank 1,,Bourbon,100,90,,,\nTank 9,,Bourbon,10,90,,,\n,BRB-750,,,,6,10,6\n,Mystery Gin,,,,12,,`, "stock"), ctx());
  it("then a proofing tank opens in processing", () => expect([rows[0].events[0].toAccount, rows[0].events[0].proofGallons]).toEqual(["processing", 90]));
  it("then a tank we don't have is unmatched", () => expect(rows[1].reasons[0]).toMatch(/No tank called "Tank 9"/));
  it("then cases and loose bottles add up", () => expect(rows[2].events[0].units).toBe(66));
  it("then a product we don't have is unmatched", () => expect(rows[3].state).toBe("unmatched"));
});

/** The old system's March: the same month worked by hand in reports.spec.ts. */
const OPENING = "Barrel,Spirit,Fill Date,Wine Gallons,Proof\nOLD,Bourbon whiskey,1/5/2023,50,120";
const MONTH = `Date,Transaction Type,Barrel,From,To,Product,Spirit,Wine Gallons,Proof,Proof Gallons,Bottles
3/8/2026,Distillation Run,,,Receiver,,Bourbon whiskey,80,140,112,
3/9/2026,Barrel Fill,NEW,Receiver,,,Bourbon whiskey,50,125,62.5,
3/10/2026,Move to processing,,Receiver,Tank 1,,,20,140,28,
3/12/2026,Barrel loss,OLD,,,,,2,120,2.4,
3/12/2026,Barrel Dump,OLD,,Tank 1,,,48,120,57.6,
3/15/2026,Bottling,,Tank 1,,BRB-750,,,,,100
3/15/2026,Zork,,,,,,1,100,1,
3/20/2026,Tax Paid Removal,,,,BRB-750,,,,,60
4/1/2026,Tax Paid Removal,,,,BRB-750,,,,,12`;
const FILED: Filed = { "5110.40|I|14": 90.5, "5110.11|I|1": 60, "5110.11|I|2": 62.5, "5110.11|I|17": 57.6, "5110.11|I|22": 2.4, "5110.11|I|23": 62.5, "5110.28|I|2": 85.6, "5110.28|II|33": 10.7, "5000.24|tax|9": 28.88 };
const run = (month = MONTH, filed = FILED, written: Record<string, string> = {}) => {
  const r = replay({ orgId: "o1", facilityId: "f1", month: "2026-03", vessels, skus, files: [file(OPENING), file(month)] });
  return { r, checks: compare(filed, r, written) };
};
const check = (checks: ReturnType<typeof compare>, key: string) => checks.find((c) => c.key === key);

describe("replaying the last filed month", () => {
  it("then every line that was filed matches", () => expect(resultOf(run().checks)).toEqual({ matched: 9, explained: 0, open: 0, total: 9, done: true }));
  it("then rows from another month are left out", () => expect(run().r.plans[1].rows[8].state).toBe("skipped"));
  it("then a word nobody has matched waits for a person", () => expect(run().r.plans[1].rows[6].state).toBe("unmatched"));

  describe("given the filed storage loss was left off", () => {
    const { checks } = run(MONTH, { ...FILED, "5110.11|I|22": 0, "5110.11|I|23": 64.9 });
    it("then the entry behind it is the cause", () => expect(check(checks, "5110.11|I|22")?.cause).toMatch(/2026-03-12 is exactly 2\.40/));
    it("then the closing line carries it", () => expect(check(checks, "5110.11|I|23")?.cause).toBe("Carries the difference on line 22."));
  });
  describe("given a difference the numbers can't explain", () => {
    const filed = { ...FILED, "5110.40|I|14": 97.2 };
    it("then it stays open", () => expect(resultOf(run(MONTH, filed).checks)).toMatchObject({ open: 1, done: false }));
    it("then a cause a person writes explains it", () => expect(check(run(MONTH, filed, { "5110.40|I|14": "Grant filed a run from February late." }).checks, "5110.40|I|14")).toMatchObject({ state: "explained", causeBy: "person" }));
  });
  describe("given reports filed in whole numbers", () => {
    it("then rounding counts as a match", () => expect(check(run(MONTH, { "5110.11|I|2": 63 }).checks, "5110.11|I|2")?.state).toBe("match"));
  });
});

describe("lines nobody typed from the filed reports", () => {
  it("then a line with a number here is listed", () => expect(untyped({}, run().r).map((l) => l.key)).toContain("5110.11|I|22"));
  it("then a line typed as zero isn't", () => expect(untyped({ "5110.11|I|22": 0 }, run().r).map((l) => l.key)).not.toContain("5110.11|I|22"));
  it("then totals aren't asked for", () => expect(untyped({}, run().r).map((l) => l.key)).not.toContain("5110.11|I|24"));
});

describe("opening balances against what was filed", () => {
  const { r } = run();
  it("then a different closing line is caught", () => expect(openingChecks(FILED, r.reports).map((c) => c.matches)).toEqual([false, false, false]));
  it("then a filed closing line with a known mistake gives way to the rebuilt one", () => {
    const filed = { ...FILED, "5110.11|I|22": 0, "5110.11|I|23": 64.9 };
    const wrong = run(MONTH, filed);
    const next = monthReports(wrong.r.events, "f1", "2026-04");
    expect(openingChecks(filed, next, wrong.checks)[0]).toMatchObject({ filed: 64.9, opening: 62.5, matches: true });
  });
});
