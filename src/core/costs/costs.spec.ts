import { describe, expect, it } from "vitest";
import { type LedgerEvent, bottleProofGallons } from "../ledger/model";
import type { Sku } from "../plant/model";
import type { Invoice } from "../sales/model";
import { type CostRate, NO_BATCH, OPENING, PROCESS, barrelKey, bottleCost, costBook, invoiceSales, margins, materialKey, monthlyCost, packKey, rateAt } from "./model";

const sku: Sku = { id: "s1", orgId: "o1", code: "BRB-750", name: "Bourbon", sizeMl: 750, proof: 90, priceCents: 3000, casePack: 6 };
const CASES = "cases:f1:s1";
let n = 0;
const ev = (type: LedgerEvent["type"], day: number, e: Partial<LedgerEvent>): LedgerEvent => ({
  id: `e${++n}`, orgId: "o1", facilityId: "f1", type, happenedAt: new Date(Date.UTC(2026, 2, day, 18)), recordedAt: new Date(Date.UTC(2026, 2, day, 18)), recordedBy: "Pat", actor: "person", fromAccount: null, toAccount: null,
  fromHolder: null, toHolder: null, wineGallons: 0, proof: 0, proofGallons: 0, batchId: null, skuId: null, units: 0, note: null, data: null, reverses: null, draftId: null, ...e,
});
const rate = (key: string, dollars: number, from = "2026-01"): CostRate => ({ key, dollars, from });
const RATES = [rate(materialKey("corn"), 0.5), rate(PROCESS, 2), rate(barrelKey("new"), 300), rate(packKey("s1"), 3), rate(OPENING, 10)];

/** 1,000 lb of corn, 100 PG of hearts and 25 of tails, one 50 PG barrel that loses 5, 100 bottles, 60 sold. */
const EVENTS = [
  ev("mashed", 1, { batchId: "m1", data: { materials: { corn: 1000 } } }),
  ev("distilled", 5, { batchId: "m1", toHolder: "receiver", proofGallons: 100 }),
  ev("distilled", 5, { batchId: "m1", toHolder: "feints", proofGallons: 25 }),
  ev("barrel_filled", 6, { fromHolder: "receiver", toHolder: "b_1", proofGallons: 50 }),
  ev("loss", 10, { fromHolder: "b_1", proofGallons: 5 }),
  ev("barrel_dumped", 11, { fromHolder: "b_1", toHolder: "tank", proofGallons: 45 }),
  ev("bottled", 12, { fromHolder: "tank", toHolder: CASES, skuId: "s1", units: 100, proofGallons: bottleProofGallons(750, 90, 100) }),
  ev("removed_taxpaid", 20, { fromHolder: CASES, skuId: "s1", units: 60, proofGallons: bottleProofGallons(750, 90, 60), data: { invoiceId: "i1" } }),
];
const book = costBook(EVENTS, RATES);
const dollars = (cents: number | undefined) => Math.round(cents ?? 0) / 100;

describe("cost followed through the ledger", () => {
  it("then a batch costs its grain and its running", () => expect(dollars(book.batches[0].cents)).toBe(750));
  it("then half the hearts leave half their cost in the receiver", () => expect(dollars(book.holding.get("receiver")?.cents)).toBe(300));
  it("then the angels' share raises what is left", () => expect(dollars(costBook(EVENTS.slice(0, 5), RATES).holding.get("b_1")?.cents)).toBe(600));
  it("then a bottle carries spirit, barrel and packaging", () => expect(bottleCost(book, "s1")?.perBottle).toBeCloseTo(600 * (17.83 / 45) + 300, 1));
  it("then the month's cost of goods is the bottles that left", () => expect(monthlyCost(book, "f1", "2026-03")).toEqual({ cogsCents: 32264, complete: true }));
  it("then a month with nothing sold has no figure", () => expect(monthlyCost(book, "f1", "2026-04")).toBeNull());
});

describe("given a price nobody set", () => {
  const partial = costBook(EVENTS, RATES.filter((r) => r.key !== barrelKey("new")));
  it("then the bottles say which one is missing", () => expect([...(bottleCost(partial, "s1")?.missing ?? [])]).toEqual([barrelKey("new")]));
  it("then the month isn't complete", () => expect(monthlyCost(partial, "f1", "2026-03")?.complete).toBe(false));
});

describe("given a still run without a mash", () => {
  it("then its cost says so", () => expect([...costBook([ev("distilled", 5, { toHolder: "receiver", proofGallons: 10 })], RATES).holding.get("receiver")?.missing ?? []]).toEqual([NO_BATCH]));
});

describe("given an entry that was undone", () => {
  const undone = [...EVENTS, ev("reversal", 21, { reverses: EVENTS[7].id })];
  it("then it never cost anything", () => expect(monthlyCost(costBook(undone, RATES), "f1", "2026-03")).toBeNull());
});

describe("a price that changes", () => {
  const rates = [rate("material:corn", 0.4), rate("material:corn", 0.6, "2026-03")];
  it("then the month it starts uses the new one", () => expect(rateAt(rates, "material:corn", "2026-03")).toBe(0.6));
  it("then the month before keeps the old one", () => expect(rateAt(rates, "material:corn", "2026-02")).toBe(0.4));
});

describe("margin by product and channel", () => {
  const invoice = { id: "i1", customerId: "c1", issuedOn: "2026-03-20", status: "issued", lines: [{ skuId: "s1", description: "Bourbon", qty: 60, unitCents: 2000 }, { skuId: null, description: "Freight", qty: 1, unitCents: 5000 }] } as Invoice;
  const [row] = margins(invoiceSales([invoice], new Map([["c1", "distributor"]])), book, [sku]);
  it("then freight isn't bottle revenue", () => expect(row.revenueCents).toBe(120000));
  it("then excise is taken off at the reduced rate", () => expect(row.exciseCents).toBe(Math.round(bottleProofGallons(750, 90, 60) * 270)));
  it("then the rest is margin", () => expect(row.marginCents).toBe(120000 - 32264 - row.exciseCents));
  it("then a void invoice doesn't count", () => expect(invoiceSales([{ ...invoice, status: "void" }], new Map())).toEqual([]));
});
