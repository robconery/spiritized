import { describe, expect, it } from "vitest";
import type { NewEvent } from "../ledger/model";
import { entryTime, withEntryIds } from "./model/entries";

const now = new Date("2026-12-25T18:00:00.000Z");
const made = { madeAt: "2026-12-25T01:30:00.000Z", localDate: "2026-12-24" };

describe("given an entry made at 3:30 in the afternoon in Hawaii, already the next day in UTC", () => {
  it("when no date is picked, then it happened at that moment", () => {
    expect(entryTime(made, null, now).toISOString()).toBe(made.madeAt);
  });
  it("when today on the phone is picked, then it happened at that moment", () => {
    expect(entryTime(made, "2026-12-24", now).toISOString()).toBe(made.madeAt);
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
