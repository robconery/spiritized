import { describe, expect, it } from "vitest";
import type { NewEvent } from "../ledger/model";
import { type FloorBook, type FloorEntry, entryTime, postingFor, withEntryIds } from "./model/entries";

const now = new Date("2026-12-25T18:00:00.000Z");
const made = { madeAt: "2026-12-25T01:30:00.000Z", localDate: "2026-12-24" };

describe("given an entry made at 3:30 in the afternoon in Hawaii, already the next day in UTC", () => {
  it("when no date is picked, then it is dated on the day in Hawaii", () => {
    expect(entryTime(made, null, now).toISOString()).toBe("2026-12-24T23:59:59.062Z");
  });
  it("when an hour passes, then the later entry still comes after", () => {
    expect(entryTime({ ...made, madeAt: "2026-12-25T02:30:00.000Z" }, null, now) > entryTime(made, null, now)).toBe(true);
  });
  it("when it was made in the morning, then it happened at that moment", () => {
    expect(entryTime({ ...made, madeAt: "2026-12-24T19:00:00.000Z" }, "2026-12-24", now).toISOString()).toBe("2026-12-24T19:00:00.000Z");
  });
  it("when an earlier day is picked, then it is noon that day", () => {
    expect(entryTime(made, "2026-12-20", now).toISOString()).toBe("2026-12-20T12:00:00.000Z");
  });
  it("when a later day is picked, then it is refused", () => {
    expect(() => entryTime(made, "2026-12-25", now)).toThrow("That date is in the future.");
  });
});

describe("given a phone whose clock is wrong", () => {
  it("when it runs an hour fast, then the entry happened when it arrived", () => {
    expect(entryTime({ madeAt: "2026-12-25T19:00:00.000Z", localDate: "2026-12-25" }, null, now)).toEqual(now);
  });
  it("when it went back to 1970, then the entry is refused", () => {
    expect(() => entryTime({ madeAt: "1970-01-02T00:00:00.000Z", localDate: "1970-01-02" }, null, now)).toThrow("clock was wrong");
  });
});

describe("given a barrel dump", () => {
  const dump = { type: "barrel_dumped" } as NewEvent;
  const loss = { type: "loss" } as NewEvent;
  it("when one try finds a difference to post and another doesn't, then the dump has the same id in both", () => {
    expect(withEntryIds("e", [loss, dump])[1].id).toBe(withEntryIds("e", [dump])[0].id);
  });
});

describe("given spirits gauged warm", () => {
  const facility = { id: "f1", orgId: "o1", name: "Still house", kind: "dsp" as const, registry: null, location: null };
  const tank = (id: string, kind: "receiver" | "proofing" | "fermenter") => ({ id, orgId: "o1", facilityId: "f1", name: id, kind, capacityGal: null });
  const book: FloorBook = { plant: { facilities: [facility], vessels: [tank("r1", "receiver"), tank("t1", "proofing"), tank("v1", "fermenter")], barrels: [], batches: [], skus: [] }, events: [], periods: [], now };
  const entry = (kind: FloorEntry["kind"], fields: FloorEntry["fields"]): FloorEntry => ({ id: "e1", orgId: "o1", kind, fields: [["facilityId", "f1"], ...fields], ...made });
  const move = (temp: string) => postingFor(entry("toproc", [["fromVesselId", "r1"], ["intoVesselId", "t1"], ["wg", "53"], ["proof", "101"], ["temp", temp]]), { name: "Grant" }, book).events[0];

  it("when the temperature is given, then the proof is corrected with the TTB table", () => expect(move("95").proof).toBe(86.1));
  it("when the temperature is given, then the readings stay on the entry", () => expect(move("95").data?.readings).toMatchObject({ gallons: 53, hydrometer: 101, tempF: 95 }));
  it("when no temperature is given, then the numbers stand as typed", () => expect(move("")).toMatchObject({ wineGallons: 53, proof: 101 }));
  it("when only one cut is warm, then only that cut is corrected", () => {
    const run = postingFor(entry("still", [["hearts_wg", "10"], ["hearts_proof", "101"], ["hearts_temp", "95"], ["hearts_to", "r1"], ["tails_wg", "5"], ["tails_proof", "60"], ["tails_to", "r1"]]), { name: "Grant" }, book);
    expect(run.events.map((e) => e.proof)).toEqual([86.1, 60]);
  });
  it("when a mash names its grain, then the entry carries the pounds", () => {
    const mash = postingFor(entry("mash", [["vesselId", "v1"], ["spirit", "Bourbon"], ["gallons", "500"], ["mat_corn", "840"], ["mat_rye", ""]]), { name: "Grant" }, book);
    expect(mash.events[0].data?.materials).toEqual({ corn: 840 });
  });
});
