import { beforeEach, describe, expect, it } from "vitest";
import { D1FoundingSeats, D1SeatHolds } from "./billing";
import { testDb } from "./testing/sqlite";

const now = new Date("2026-12-25T00:00:00Z");
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

describe("holding a founding place in the database", () => {
  let t: ReturnType<typeof testDb>;
  let seats: D1FoundingSeats;
  let holds: D1SeatHolds;
  const distillery = (id: string, status: string, comped = 0, plan = "founding-1") => {
    t.sqlite.exec(`insert into org (id, name, sample, comped, owner_id, invoice_prefix, created_at) values ('${id}', '${id}', 0, ${comped}, 'u', 'X', 0)`);
    t.sqlite.exec(`insert into subscription (org_id, paid_by, stripe_customer_id, plan, status, updated_at) values ('${id}', 'u', 'cus_${id}', '${plan}', '${status}', 0)`);
  };
  const hold = (orgId: string, at = now) => holds.hold({ orgId, now: at, until: new Date(at.getTime() + 45 * 60_000), seats: 2 });
  beforeEach(() => {
    t = testDb();
    seats = new D1FoundingSeats(t.db);
    holds = new D1SeatHolds(t.db);
    distillery("paying", "active");
  });

  describe("given one of two places is taken", () => {
    it("then only one of two distilleries asking at once gets the other", async () => {
      await Promise.all([hold("a"), hold("b")]);
      expect([await seats.heldBy("a", now), await seats.heldBy("b", now)].filter(Boolean)).toHaveLength(1);
    });
    it("then the same distillery can hold its place again", async () => {
      await hold("a");
      await hold("a", later(10));
      expect(await seats.heldBy("a", later(50))).toBe(true);
    });
    it("then an expired hold frees the place", async () => {
      await hold("a");
      await hold("b", later(46));
      expect(await seats.heldBy("b", later(46))).toBe(true);
    });
  });

  describe("given distilleries that don't use a place", () => {
    beforeEach(() => {
      distillery("free", "active", 1);
      distillery("ended", "canceled");
      distillery("fullprice", "active", 0, "full-1");
    });
    it("then only the founding one that pays is counted", async () => {
      expect((await seats.count(now)).taken).toBe(1);
    });
  });

  describe("given a held place whose checkout finished", () => {
    it("then it is counted once", async () => {
      await hold("a");
      distillery("a", "trialing");
      expect(await seats.count(now)).toEqual({ taken: 2, held: 0 });
    });
  });
});
