import { beforeEach, describe, expect, it } from "vitest";
import { exceptions } from "../ledger/model";
import { ReadOnlyCompany } from "../tenancy/model";
import { FixedClock, RecordingLogger } from "../testing/fakes";
import { FakeDistillery, RecordingReceipts, aWorker, anEntry } from "../testing/floor";
import { PostFloorEntries } from "./commands/post-entries";
import { ENTRY_KINDS, type FloorEntry } from "./model/entries";

const NOW = new Date("2026-12-25T18:00:00.000Z");

describe("given a distillery and a phone with floor entries", () => {
  let d: FakeDistillery;
  let receipts: RecordingReceipts;
  let send: (entries: FloorEntry[], who?: ReturnType<typeof aWorker>) => Promise<void>;
  beforeEach(() => {
    d = new FakeDistillery();
    receipts = new RecordingReceipts();
    const cmd = new PostFloorEntries({ log: d, batches: d, ledger: d, periods: d.periodReader, plant: d.plantReader, clock: new FixedClock(NOW), logger: new RecordingLogger() });
    send = (entries, who = aWorker()) => {
      receipts = new RecordingReceipts();
      return cmd.execute({ who, entries, receipts });
    };
  });

  describe("when a whole shift with every kind of work arrives in one batch", () => {
    const shift = () => [
      anEntry("1", "mash"),
      anEntry("2", "reading"),
      anEntry("3", "still", { batchId: "m_1" }),
      anEntry("4", "fill"),
      anEntry("5", "regauge"),
      anEntry("6", "dump"),
      anEntry("7", "toproc"),
      anEntry("8", "bottle"),
      anEntry("9", "remove"),
      anEntry("10", "loss"),
    ];
    beforeEach(() => send(shift()));

    it("then every entry is confirmed", () => {
      expect(receipts.ok).toHaveLength(ENTRY_KINDS.length);
    });
    it("then the reading belongs to the mash sent just before it", () => {
      expect(d.events.find((e) => e.type === "reading")?.batchId).toBe("m_1");
    });
    it("then the still run carries the spirit of that mash", () => {
      expect(d.events.find((e) => e.type === "distilled")?.data?.spirit).toBe("Bourbon whiskey");
    });

    describe("when the same batch is sent again", () => {
      let before: string;
      beforeEach(async () => {
        before = JSON.stringify([d.events, d.plant.batches]);
        await send(shift());
      });
      it("then nothing changes in the ledger or the batches", () => {
        expect(JSON.stringify([d.events, d.plant.batches])).toBe(before);
      });
      it("then every entry is confirmed again", () => {
        expect(receipts.ok).toHaveLength(ENTRY_KINDS.length);
      });
    });
  });

  describe("when one batch holds the same entry twice", () => {
    beforeEach(() => send([anEntry("1", "loss"), anEntry("1", "loss")]));
    it("then it is recorded once", () => {
      expect(d.events).toHaveLength(1);
    });
  });

  describe("when a mash saved its batch and the request died before the ledger entry", () => {
    beforeEach(async () => {
      d.failNextAppend = true;
      await send([anEntry("1", "mash")]).catch(() => {});
      await send([anEntry("1", "mash")]);
    });
    it("then the retry leaves one batch", () => {
      expect(d.plant.batches.map((b) => b.code)).toEqual(["26-001"]);
    });
    it("then the retry leaves one ledger entry for it", () => {
      expect(d.events.map((e) => e.batchId)).toEqual(["m_1"]);
    });
  });

  describe("when a write fails", () => {
    beforeEach(async () => {
      d.failNextAppend = true;
      await send([anEntry("1", "loss")]).catch(() => {});
    });
    it("then no entry is confirmed, so the phone keeps it", () => {
      expect(receipts.ok).toEqual([]);
    });
  });

  describe("when two mashes arrive together", () => {
    beforeEach(() => send([anEntry("1", "mash"), anEntry("2", "mash")]));
    it("then each gets its own code", () => {
      expect(d.plant.batches.map((b) => b.code).sort()).toEqual(["26-001", "26-002"]);
    });
  });

  describe("when an entry was made yesterday", () => {
    beforeEach(() => send([anEntry("1", "loss")]));
    it("then it keeps the time on the phone", () => {
      expect(d.events[0].happenedAt.toISOString()).toBe("2026-12-24T20:00:00.000Z");
    });
    it("then it is recorded at the server's time", () => {
      expect(d.events[0].recordedAt).toEqual(NOW);
    });
  });

  describe("when the month of an entry closed before it arrived", () => {
    beforeEach(() => {
      d.close("2026-11");
      return send([anEntry("1", "mash", { at: "2026-11-30" }), anEntry("2", "loss")]);
    });
    it("then it is refused with the reason", () => {
      expect(receipts.reasons.get("1")).toMatch(/^November 2026 is closed\./);
    });
    it("then no batch is left behind", () => {
      expect(d.plant.batches).toEqual([]);
    });
    it("then the entries after it still post", () => {
      expect(receipts.ok).toEqual(["2"]);
    });
  });

  describe("when another phone filled the barrel first", () => {
    beforeEach(async () => {
      await send([anEntry("1", "fill")]);
      await send([anEntry("2", "fill")]);
    });
    it("then the second fill is refused with the barrel's number", () => {
      expect(receipts.reasons.get("2")).toBe("Barrel B1 isn't empty.");
    });
  });

  describe("when two phones take more out of a receiver than it holds", () => {
    beforeEach(async () => {
      await send([anEntry("1", "still", { hearts_wg: "15" })]);
      await send([anEntry("2", "toproc")]);
      await send([anEntry("3", "toproc")]);
    });
    it("then both post", () => {
      expect(d.events.filter((e) => e.type === "to_processing")).toHaveLength(2);
    });
    it("then the exceptions show the receiver below zero", () => {
      expect(exceptions(d.events, new Map([["r1", "R-1"]]))[0].holder).toBe("r1");
    });
  });

  describe("when an entry names another company", () => {
    beforeEach(() => send([anEntry("1", "loss", {}, { orgId: "o2" })]));
    it("then nothing is recorded", () => {
      expect(d.events).toEqual([]);
    });
  });

  describe("when the company is read-only", () => {
    it("then the whole batch is refused", async () => {
      await expect(send([anEntry("1", "loss")], aWorker({ readOnly: true }))).rejects.toBeInstanceOf(ReadOnlyCompany);
    });
  });
});
