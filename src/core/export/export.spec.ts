import { describe, expect, it } from "vitest";
import { allowed } from "../tenancy/model";
import type { LedgerEvent } from "../ledger/model";
import { csvCell, exportFiles, exportName } from "./model";

const now = new Date("2026-04-20T12:00:00Z");
const base: LedgerEvent = {
  id: "e1", orgId: "o1", facilityId: "f1", type: "opening", happenedAt: new Date("2026-03-01T00:00:00Z"), recordedAt: new Date("2026-03-01T00:00:00Z"), recordedBy: "Pat", actor: "person",
  fromAccount: "outside", toAccount: "storage", fromHolder: null, toHolder: "b_1", wineGallons: 50, proof: 120, proofGallons: 60, batchId: null, skuId: null, units: 0, note: "=SUM(A1)", data: { spirit: "Rum" }, reverses: null, draftId: null,
};
const files = exportFiles({
  company: "Garden Isle",
  now,
  records: { customers: [{ id: "c1", orgId: "o1", name: 'Joe "Two" Bar', terms: 30 }], drafts: [] },
  events: [base],
  plant: { facilities: [{ id: "f1", orgId: "o1", name: "Still house", kind: "dsp", registry: null, location: null }], vessels: [], barrels: [{ id: "b_1", orgId: "o1", facilityId: "f1", number: "218", cooperage: null, sizeGal: 53, charLevel: null, rack: null }], batches: [], skus: [] },
  periods: [],
  names: new Map([["b_1", "Barrel 218"]]),
});
const text = (name: string) => files.find((f) => f.name.startsWith(name))?.text ?? "";

describe("exporting a company", () => {
  it("then the ledger names what the spirits were in", () => expect(text("ledger.csv")).toContain("Barrel 218"));
  it("then a note that looks like a formula can't run", () => expect(text("ledger.csv")).toContain(",'=SUM(A1),"));
  it("then the barrel shows what it holds", () => expect(text("barrels.csv")).toMatch(/218,Still house,aging,Rum/));
  it("then the reports carry their lines", () => expect(text("reports-still-house")).toContain("2026-03,open,5110.11"));
  it("then quotes survive", () => expect(text("records/customers.csv")).toContain('"Joe ""Two"" Bar"'));
  it("then an empty kind has no sheet", () => expect(text("records/drafts.csv")).toBe(""));
  it("then the JSON holds the records as stored", () => expect(JSON.parse(text("everything.json")).records.customers[0].id).toBe("c1"));
});

describe("a number in a cell", () => {
  it("then a negative number stays a number", () => expect(csvCell(-4)).toBe("-4"));
});

describe("who can export", () => {
  it("then the owner of a lapsed company still can", () => expect(allowed({ role: "owner", readOnly: true }, "export")).toBe(true));
  it("then the floor can't", () => expect(allowed({ role: "staff" }, "export")).toBe(false));
});

describe("the download's name", () => {
  it("then it carries the company and the day", () => expect(exportName("Kōloa & Sons", now)).toMatch(/^k.*sons-proofline-2026-04-20\.zip$/));
});
