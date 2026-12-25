import { beforeEach, describe, expect, it } from "vitest";
import { removalEvent } from "../floor/model";
import { type LedgerEvent, balances, bottleProofGallons, daysUntilDue, proofGallons, reversalOf } from "./model";

const stamp = (e: Omit<LedgerEvent, "orgId" | "recordedAt" | "recordedBy" | "actor" | "draftId">): LedgerEvent => ({ ...e, orgId: "o1", recordedAt: e.happenedAt, recordedBy: "Grant", actor: "person", draftId: null });

describe("given wine gallons and true proof", () => {
  describe("when proof gallons are worked out for 52 wine gallons at 125 proof", () => {
    it("then they are 65 proof gallons", () => {
      expect(proofGallons(52, 125)).toBe(65);
    });
  });
  describe("when 12 bottles of 750 mL at 92 proof leave", () => {
    it("then they carry 2.19 proof gallons", () => {
      expect(bottleProofGallons(750, 92, 12)).toBe(2.19);
    });
  });
});

describe("given November's reports", () => {
  describe("when it is December 10", () => {
    it("then they are due in 5 days", () => {
      expect(daysUntilDue("2026-11", new Date("2026-12-10T18:00:00Z"))).toBe(5);
    });
  });
  describe("when it is December 17", () => {
    it("then they are 2 days late", () => {
      expect(daysUntilDue("2026-11", new Date("2026-12-17T18:00:00Z"))).toBe(-2);
    });
  });
});

describe("given a taxpaid removal of 12 bottles", () => {
  const sku = { id: "s1", orgId: "o1", code: "BSW", name: "Barrel Select", sizeMl: 750, proof: 92, priceCents: 2400, casePack: 6 };
  const opening = stamp({ id: "e0", facilityId: "f1", type: "opening", happenedAt: new Date("2026-11-01"), fromAccount: "outside", toAccount: "processing", fromHolder: null, toHolder: "t1", wineGallons: 10, proof: 92, proofGallons: 9.2, batchId: null, skuId: null, units: 0, note: null, data: null, reverses: null });
  const removal = stamp(removalEvent({ id: "e1", facilityId: "f1", at: new Date("2026-11-20"), sku, units: 12, channel: "tasting room", note: null }));

  describe("when the person who logged it reverses it", () => {
    let after: number;
    beforeEach(() => {
      const rev = stamp(reversalOf(removal, "e2", removal.happenedAt));
      after = balances([opening, removal, rev]).processing;
    });
    it("then processing is back to where it was", () => {
      expect(after).toBe(9.2);
    });
  });

  describe("when someone tries to reverse the reversal", () => {
    it("then it is refused", () => {
      const rev = stamp(reversalOf(removal, "e2", removal.happenedAt));
      expect(() => reversalOf(rev, "e3", removal.happenedAt)).toThrow();
    });
  });
});
