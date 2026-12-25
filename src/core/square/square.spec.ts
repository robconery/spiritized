import { describe, expect, it } from "vitest";
import type { Sku } from "../plant/model";
import { propose } from "./model/mapping";
import { businessDate, pullFrom, readEvent } from "./model/sales";
import { shelfLine } from "./model/shelf";

const sku = (code: string, name: string, sizeMl: number): Sku => ({ id: code, orgId: "a", code, name, sizeMl, proof: 90, priceCents: 0, casePack: 6 });
const skus = [sku("BSW-750", "Barrel Select Whiskey", 750), sku("SLR-750", "Silver Rum", 750), sku("SLR-375", "Silver Rum", 375), sku("SMW-750", "Single Malt Whiskey", 750), sku("RYE-750", "Barrel Select Rye Whiskey", 750)];
const item = (name: string, variation = "Regular", code: string | null = null) => propose({ name, variation, sku: code }, skus).target;

describe("proposing what a Square item is", () => {
  it("given a matching code, then it is that bottle whatever the name says", () => {
    expect(item("House special", "Regular", "slr 750")).toEqual({ kind: "bottle", skuId: "SLR-750" });
  });
  it("given a name and a size, then it is the bottle of that size", () => {
    expect(item("Silver Rum", "375 mL")).toEqual({ kind: "bottle", skuId: "SLR-375" });
  });
  it("given a name that fits two sizes and no size, then a person picks", () => {
    expect(item("Silver Rum")).toBeNull();
  });
  it("given a size nobody bottles, then a person picks", () => {
    expect(item("Silver Rum", "1 L")).toBeNull();
  });
  it("given ounces, then it is a pour of that many millilitres from the big bottle", () => {
    expect(item("Silver Rum", "1.5 oz")).toEqual({ kind: "pour", skuId: "SLR-750", ml: 44 });
  });
  it("given the word neat, then it is a standard pour", () => {
    expect(item("Barrel Select Whiskey neat")).toEqual({ kind: "pour", skuId: "BSW-750", ml: 44 });
  });
  it("given a product with Single in its own name, then the bottle isn't read as a drink", () => {
    expect(item("Single Malt Whiskey")).toEqual({ kind: "bottle", skuId: "SMW-750" });
  });
  it("given one product's name inside another's, then the longer name wins", () => {
    expect(item("Barrel Select Rye Whiskey")).toEqual({ kind: "bottle", skuId: "RYE-750" });
  });
  it("given a cocktail that names no product, then a person picks", () => {
    expect(item("Old Fashioned")).toBeNull();
  });
  it("given a T-shirt, then it is ignored", () => {
    expect(item("Logo T-shirt", "Large")).toEqual({ kind: "ignore" });
  });
});

describe("the day a sale belongs to", () => {
  it("given an evening sale in Hawaii, then it is that day there, not the next day in UTC", () => {
    expect(businessDate(new Date("2026-12-01T06:30:00Z"), "Pacific/Honolulu")).toBe("2026-11-30");
  });
  it("given a time zone nobody knows, then it falls back to UTC", () => {
    expect(businessDate(new Date("2026-12-01T06:30:00Z"), "Nowhere/Land")).toBe("2026-12-01");
  });
});

describe("what is on the shelf", () => {
  it("given twelve bottles and three pours, then eleven are sealed and one is open", () => {
    expect(shelfLine("room", skus[0], 12, { units: 0, ml: -132 })).toMatchObject({ bottles: 11, openMl: 618, shortMl: 0 });
  });
  it("given one bottle poured to the last drop, then nothing is left", () => {
    expect(shelfLine("room", skus[0], 1, { units: 0, ml: -750 })).toMatchObject({ bottles: 0, openMl: 0, shortMl: 0 });
  });
  it("given more sold than came in, then it says how much is missing", () => {
    expect(shelfLine("room", skus[0], 1, { units: -3, ml: 0 })).toMatchObject({ bottles: 0, shortMl: 1500 });
  });
});

describe("where a catch-up starts", () => {
  const now = new Date("2026-12-24T20:00:00Z");
  it("given it never ran, then from a day before the start date", () => {
    expect(pullFrom({ startsOn: "2026-12-01", pulledTo: null, deepPulledTo: null }, now).since.toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });
  it("given it ran five minutes ago, then a quarter of an hour before that", () => {
    expect(pullFrom({ startsOn: "2026-12-01", pulledTo: new Date("2026-12-24T19:55:00Z"), deepPulledTo: new Date("2026-12-24T10:00:00Z") }, now).since.toISOString()).toBe("2026-12-24T19:40:00.000Z");
  });
  it("given a day since the deep one, then it reaches past Square's 72 hours for offline sales", () => {
    expect(pullFrom({ startsOn: "2026-12-01", pulledTo: new Date("2026-12-24T19:55:00Z"), deepPulledTo: new Date("2026-12-23T10:00:00Z") }, now).since.toISOString()).toBe("2026-12-21T19:00:00.000Z");
  });
});

describe("reading a Square notice", () => {
  // Shapes from developer.squareup.com, reference, webhooks.
  it("given a payment, then it names the order", () => {
    expect(readEvent(JSON.stringify({ merchant_id: "M1", type: "payment.updated", data: { object: { payment: { id: "p", order_id: "O1", status: "COMPLETED" } } } }))?.orderId).toBe("O1");
  });
  it("given an order change, then it names the order", () => {
    expect(readEvent(JSON.stringify({ merchant_id: "M1", type: "order.updated", data: { object: { order_updated: { order_id: "O2", version: 4 } } } }))?.orderId).toBe("O2");
  });
  it("given something that isn't JSON, then nothing", () => {
    expect(readEvent("hello")).toBeNull();
  });
});

