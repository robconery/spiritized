import { describe, expect, it } from "vitest";
import { anEntry } from "../testing/floor";
import { BATCH_ENTRIES, type OutboxEntry, heldBy, nextBatch, retryDelay, settle, shownBy, summarize } from "./model/outbox";

const waiting = (seq: number, over: Partial<OutboxEntry> = {}): OutboxEntry => ({ ...anEntry(`e${seq}`, "loss"), userId: "u1", seq, status: "waiting", reason: null, sentAt: null, summary: "", ...over });

describe("given an outbox with 500 entries waiting", () => {
  const all = Array.from({ length: 500 }, (_, n) => waiting(500 - n));
  it("when a batch is taken, then it is full", () => {
    expect(nextBatch(all)).toHaveLength(BATCH_ENTRIES);
  });
  it("when a batch is taken, then the oldest goes first", () => {
    expect(nextBatch(all)[0].seq).toBe(1);
  });
});

describe("given an entry with more fields than a batch carries", () => {
  const huge = waiting(1, { fields: Array.from({ length: 2000 }, (_, n) => ["barrelId", `b${n}`]) });
  it("when a batch is taken, then it goes alone and doesn't block the outbox", () => {
    expect(nextBatch([huge, waiting(2)]).map((e) => e.seq)).toEqual([1]);
  });
});

describe("given an entry that needs a look", () => {
  const refused = settle(waiting(1), { id: "e1", ok: false, reason: "November 2026 is closed." }, "2026-12-25T18:00:00.000Z");
  it("then it keeps the reason", () => {
    expect(refused.reason).toBe("November 2026 is closed.");
  });
  it("when a batch is taken, then it isn't sent by itself", () => {
    expect(nextBatch([refused])).toEqual([]);
  });
});

describe("given a batch the server answered without naming an entry", () => {
  it("then that entry keeps waiting", () => {
    expect(settle(waiting(1), undefined, "x").status).toBe("waiting");
  });
});

describe("given an entry the ledger has", () => {
  const sent = settle(waiting(1), { id: "e1", ok: true }, "2026-12-25T18:00:00.000Z");
  it("when the page is older, then the phone still shows it", () => {
    expect(shownBy(sent, "2026-12-25T17:59:00.000Z")).toBe(false);
  });
  it("when the page is newer, then the page shows it", () => {
    expect(shownBy(sent, "2026-12-25T18:00:01.000Z")).toBe(true);
  });
});

describe("given a fill waiting on this phone", () => {
  const fill = waiting(1, { ...anEntry("e1", "fill", { barrelId: ["b1", "b2"] }), userId: "u1" });
  it("then its barrels can't be picked again", () => {
    expect([...heldBy([fill]).filled]).toEqual(["b1", "b2"]);
  });
  it("when the server refused it, then its barrels can be picked", () => {
    expect(heldBy([{ ...fill, status: "look" }]).filled.size).toBe(0);
  });
});

describe("given a mash waiting on this phone", () => {
  it("then the still can run on the batch it will become", () => {
    expect(heldBy([waiting(1, anEntry("abc", "mash"))]).mashes).toEqual([{ batchId: "m_abc", spirit: "Bourbon whiskey" }]);
  });
});

describe("given a server that keeps failing", () => {
  it("then the wait between tries stops growing at 30 seconds", () => {
    expect([1, 2, 3, 4, 5, 50].map(retryDelay)).toEqual([2, 4, 8, 15, 30, 30]);
  });
});

describe("given a filled-in form", () => {
  it("when it is summed up, then ids read as the form showed them", () => {
    const names = new Map([["barrelId=b1", "RB-0101"], ["label:wg", "Wine gallons"]]);
    expect(summarize([["facilityId", "f1"], ["barrelId", "b1"], ["wg", "52"], ["note", ""]], names)).toBe("RB-0101 · Wine gallons 52");
  });
});
