import { beforeEach, describe, expect, it } from "vitest";
import { monthReports } from "../../core/reports/model";
import type { SquareOrder } from "../../core/square/model/sales";
import type { SaleMode, Target } from "../../core/square/model/mapping";
import { shelf } from "../../core/square/model/shelf";
import { ReadOnlyCompany } from "../../core/tenancy/model";
import { connectedWorld, hasConnectionTables } from "./testing/connected";

type World = ReturnType<typeof connectedWorld>;
const RUM: Target = { kind: "bottle", skuId: "a-rum" };
const RUM_POUR: Target = { kind: "pour", skuId: "a-rum", ml: 50 };

const order = (o: Partial<SquareOrder> & { id: string; sold?: [string, number][]; back?: [string, number][] }): SquareOrder => ({
  locationId: "L1",
  state: "COMPLETED",
  version: 1,
  at: new Date("2026-12-24T19:00:00Z"),
  changedAt: new Date("2026-12-24T19:00:00Z"),
  lines: [...(o.sold ?? []).map(([variationId, qty], n) => ({ uid: `s${n}`, kind: "sale" as const, variationId, name: variationId, qty })), ...(o.back ?? []).map(([variationId, qty], n) => ({ uid: `b${n}`, kind: "return" as const, variationId, name: variationId, qty }))],
  ...o,
});
const notice = (orderId: string, type = "payment.updated", merchant = "M1") => JSON.stringify({ merchant_id: merchant, type, event_id: "e", data: { object: { [type.startsWith("refund") ? "refund" : "payment"]: { order_id: orderId } } } });

async function live(mode: SaleMode, targets: Record<string, Target | null> = { bottle: RUM, pour: RUM_POUR }) {
  const w = connectedWorld();
  w.square.menu = [
    { variationId: "bottle", name: "Silver Rum", variation: "750 mL", sku: "SLR-750", priceCents: 2400 },
    { variationId: "pour", name: "Silver Rum", variation: "50 mL", sku: null, priceCents: 900 },
  ];
  await w.connect("square");
  await w.readCatalog.execute({ orgId: "a", by: null });
  await w.confirmSquare.execute({ who: w.owner(), mode, startsOn: "2026-12-01", locations: { L1: mode === "shelf" ? "a-room" : "a-dsp" }, targets });
  return w;
}
/** Square changes the order and sends its notice. */
async function ring(w: World, o: SquareOrder, type?: string) {
  w.square.orders.set(o.id, o);
  await w.event.execute({ body: notice(o.id, type) });
}
const bottled = (w: World, units = 100) =>
  w.post("a", [{ id: "bottling", facilityId: "a-dsp", type: "bottled", happenedAt: new Date("2026-12-02T12:00:00Z"), fromAccount: "processing", toAccount: "processing", fromHolder: null, toHolder: "cases:a-dsp:a-rum", wineGallons: 0, proof: 80, proofGallons: 0, batchId: null, skuId: "a-rum", units, note: null, data: null, reverses: null }]);
const moveIn = (w: World, units: number, id = "move-1") => w.move.execute({ who: w.owner(), id, fromFacilityId: "a-dsp", toFacilityId: "a-room", skuId: "a-rum", units, at: new Date("2026-12-10T12:00:00Z"), note: null });
const onShelf = async (w: World, org = "a") => shelf(await w.ledger.forOrg(org), await w.shelf.totals(org), [{ id: `${org}-rum`, orgId: org, code: "SLR-750", name: "Silver Rum", sizeMl: 750, proof: 80, priceCents: 0, casePack: 6 }])[0];

describe.runIf(hasConnectionTables)("a tasting room with its own stock", () => {
  let w: World;
  beforeEach(async () => {
    w = await live("shelf");
    await bottled(w);
    await moveIn(w, 12);
  });

  describe("given twelve bottles moved from bond", () => {
    it("then they are on the shelf", async () => {
      expect(await onShelf(w)).toMatchObject({ bottles: 12, openMl: 0 });
    });
    it("then the move is a taxpaid removal on the excise draft", async () => {
      expect(monthReports(await w.ledger.forOrg("a"), "a-dsp", "2026-12").taxpaidPg).toBe(1.9);
    });
    it("then pressing the button twice moves them once", async () => {
      await moveIn(w, 12);
      expect((await onShelf(w)).bottles).toBe(12);
    });
    it("then undoing the move takes them back off", async () => {
      await w.undo.execute({ who: w.owner(), eventId: "move-1" });
      expect((await onShelf(w))?.bottles ?? 0).toBe(0);
    });
    it("then more than bond holds can't be moved", async () => {
      await expect(moveIn(w, 500, "move-2")).rejects.toThrow("88 bottles");
    });
    it("then a read-only company can't move bottles", async () => {
      await expect(w.move.execute({ who: { ...w.owner(), readOnly: true }, id: "m", fromFacilityId: "a-dsp", toFacilityId: "a-room", skuId: "a-rum", units: 1, at: w.clock.now(), note: null })).rejects.toBeInstanceOf(ReadOnlyCompany);
    });
  });

  describe("when Square sells two bottles", () => {
    beforeEach(() => ring(w, order({ id: "O1", sold: [["bottle", 2]] })));

    it("then the shelf goes down by two", async () => {
      expect((await onShelf(w)).bottles).toBe(10);
    });
    it("then no tax removal is posted or drafted", async () => {
      expect({ taxpaid: monthReports(await w.ledger.forOrg("a"), "a-dsp", "2026-12").taxpaidPg, drafts: (await w.drafts.forOrg("a")).length }).toEqual({ taxpaid: 1.9, drafts: 0 });
    });
    it("then the same notice three times more changes nothing", async () => {
      for (let n = 0; n < 3; n++) await w.event.execute({ body: notice("O1") });
      expect((await onShelf(w)).bottles).toBe(10);
    });
    it("then two copies of the notice at once count it once", async () => {
      w.square.orders.set("O9", order({ id: "O9", sold: [["bottle", 1]] }));
      await Promise.all([w.event.execute({ body: notice("O9") }), w.event.execute({ body: notice("O9") })]);
      expect((await onShelf(w)).bottles).toBe(9);
    });
    it("then the catch-up finds it already counted", async () => {
      await w.pull.execute({ orgId: "a", by: null });
      expect((await onShelf(w)).bottles).toBe(10);
    });
    it("then the other company's shelf is untouched", async () => {
      expect(await w.shelf.totals("b")).toEqual([]);
    });

    describe("when one is refunded", () => {
      beforeEach(() => ring(w, order({ id: "R1", back: [["bottle", 1]] }), "refund.updated"));
      it("then that bottle is back on the shelf", async () => {
        expect((await onShelf(w)).bottles).toBe(11);
      });
      it("then the refund's notice again changes nothing", async () => {
        await w.event.execute({ body: notice("R1", "refund.updated") });
        expect((await onShelf(w)).bottles).toBe(11);
      });
    });

    describe("when the refund's notice names the sale and not the refund's own order", () => {
      it("then the catch-up it starts finds the refund", async () => {
        w.square.orders.set("R1", order({ id: "R1", back: [["bottle", 1]], changedAt: w.clock.now() }));
        await w.event.execute({ body: notice("O1", "refund.created") });
        expect((await onShelf(w)).bottles).toBe(11);
      });
    });

    describe("when the order is voided", () => {
      beforeEach(() => ring(w, order({ id: "O1", version: 2, state: "CANCELED", sold: [["bottle", 2]] })));
      it("then both are back on the shelf", async () => {
        expect((await onShelf(w)).bottles).toBe(12);
      });
      it("then an older notice arriving late doesn't sell them again", async () => {
        await ring(w, order({ id: "O1", version: 1, sold: [["bottle", 2]] }));
        expect((await onShelf(w)).bottles).toBe(12);
      });
    });
  });

  describe("given an older version writes after a newer one has landed", () => {
    it("then the database keeps the newer one", async () => {
      const { D1OrderBook } = await import("./square");
      const book = new D1OrderBook(w.db);
      const booked = (version: number, units: number) => ({
        order: { orgId: "a", orderId: "X", version, state: "COMPLETED", facilityId: "a-room", mode: "shelf" as const, soldOn: "2026-12-24", bookedOn: "2026-12-24", lines: [], waiting: 0, seenAt: w.clock.now() },
        claim: `claim-${version}`,
        shelf: [{ orgId: "a", id: "sq:X:sale:1", facilityId: "a-room", skuId: "a-rum", kind: "sale" as const, units, ml: 0, happenedOn: "2026-12-24", orderId: "X", note: null, recordedBy: "Square", createdAt: w.clock.now() }],
        pos: [],
      });
      await book.book(booked(5, -4));
      await book.book(booked(3, -1));
      expect((await onShelf(w)).bottles).toBe(8);
    });
  });

  describe("when Square sells pours", () => {
    beforeEach(() => ring(w, order({ id: "P1", sold: [["pour", 3]] })));
    it("then a bottle is open and 150 mL are gone from it", async () => {
      expect(await onShelf(w)).toMatchObject({ bottles: 11, openMl: 600 });
    });
    it("then a refunded pour doesn't go back in the bottle", async () => {
      await ring(w, order({ id: "P2", back: [["pour", 1]] }), "refund.updated");
      expect(await onShelf(w)).toMatchObject({ bottles: 11, openMl: 600 });
    });
  });

  describe("when someone counts nine sealed and half a bottle", () => {
    beforeEach(async () => {
      await ring(w, order({ id: "O1", sold: [["bottle", 2]] }));
      await w.count.execute({ who: w.owner(), facilityId: "a-room", skuId: "a-rum", bottles: 9, openMl: 375, note: null });
    });
    it("then that is what the shelf shows", async () => {
      expect(await onShelf(w)).toMatchObject({ bottles: 9, openMl: 375 });
    });
    it("then the ledger didn't change", async () => {
      expect(monthReports(await w.ledger.forOrg("a"), "a-dsp", "2026-12").taxpaidPg).toBe(1.9);
    });
  });

  it("given a sale from before the start date, then it isn't counted", async () => {
    await ring(w, order({ id: "OLD", at: new Date("2026-11-30T19:00:00Z"), sold: [["bottle", 1]] }));
    expect((await onShelf(w)).bottles).toBe(12);
  });
  it("given a sale at a location nobody picked, then it isn't counted", async () => {
    await ring(w, order({ id: "ELSE", locationId: "L2", sold: [["bottle", 1]] }));
    expect((await onShelf(w)).bottles).toBe(12);
  });
  it("given a notice for a Square account nobody connected, then nothing happens", async () => {
    w.square.orders.set("O1", order({ id: "O1", sold: [["bottle", 1]] }));
    await w.event.execute({ body: notice("O1", "payment.updated", "M-stranger") });
    expect((await onShelf(w)).bottles).toBe(12);
  });
  it("given the plan lapsed, then sales wait and the catch-up counts them once it is back", async () => {
    w.lapsed.add("a");
    await ring(w, order({ id: "O1", sold: [["bottle", 1]], changedAt: w.clock.now() }));
    const during = (await onShelf(w)).bottles;
    w.lapsed.delete("a");
    await w.pull.execute({ orgId: "a", by: null });
    expect([during, (await onShelf(w)).bottles]).toEqual([12, 11]);
  });

  describe("given an item nobody has matched yet", () => {
    beforeEach(async () => {
      w = await live("shelf", { pour: RUM_POUR });
      await bottled(w);
      await moveIn(w, 12);
      await ring(w, order({ id: "O1", sold: [["bottle", 2], ["pour", 1]] }));
    });
    const confirm = (targets: Record<string, Target | null>) => w.confirmSquare.execute({ who: w.owner(), mode: "shelf", startsOn: "2026-12-01", locations: {}, targets });

    it("then its sale waits", async () => {
      expect((await w.booked.waiting("a", 10)).map((o) => o.waiting)).toEqual([1]);
    });
    it("then matching it counts the waiting sale", async () => {
      await confirm({ bottle: RUM });
      expect(await onShelf(w)).toMatchObject({ bottles: 9, openMl: 700 });
    });
    it("then a changed pour size leaves the pour already sold as it was", async () => {
      await confirm({ bottle: RUM, pour: { ...RUM_POUR, ml: 100 } });
      expect((await onShelf(w)).openMl).toBe(700);
    });
    it("then another company's product can't be picked", async () => {
      await expect(confirm({ bottle: { kind: "bottle", skuId: "b-rum" } })).rejects.toThrow("Pick one of your products");
    });
  });

  describe("when someone disconnects Proofline inside Square", () => {
    const revoked = (at: string) => JSON.stringify({ merchant_id: "M1", type: "oauth.authorization.revoked", data: { type: "revocation", object: { revocation: { revoked_at: at, revoker_type: "MERCHANT" } } } });
    it("then the connection says so", async () => {
      await w.event.execute({ body: revoked("2026-12-24T20:01:00Z") });
      expect((await w.lookup.forOrg("a", "square"))?.broken).toContain("in Square");
    });
    it("then a late notice about an earlier connection doesn't break this one", async () => {
      await w.event.execute({ body: revoked("2026-12-24T18:00:00Z") });
      expect((await w.lookup.forOrg("a", "square"))?.broken).toBeNull();
    });
  });
});

describe.runIf(hasConnectionTables)("a tasting room that sells straight from bond", () => {
  let w: World;
  const pending = async () => (await w.drafts.forOrg("a")).filter((d) => d.status === "pending" && d.agent === "reconciler").map((d) => d.params.units);
  beforeEach(async () => {
    w = await live("bond");
    await bottled(w);
  });

  describe("when Square sells two bottles", () => {
    beforeEach(() => ring(w, order({ id: "O1", sold: [["bottle", 2]] })));

    it("then the Reconciler drafts their removal", async () => {
      expect(await pending()).toEqual([2]);
    });
    it("then nothing is removed until a person approves", async () => {
      expect(monthReports(await w.ledger.forOrg("a"), "a-dsp", "2026-12").taxpaidPg).toBe(0);
    });
    it("then one more sale replaces the draft, so both can't be approved", async () => {
      await ring(w, order({ id: "O2", sold: [["bottle", 1]] }));
      expect(await pending()).toEqual([3]);
    });
    it("then a refund of both leaves nothing to remove", async () => {
      await ring(w, order({ id: "R1", back: [["bottle", 2]] }), "refund.updated");
      expect(await pending()).toEqual([]);
    });
    it("then the notice again adds no second draft", async () => {
      await w.event.execute({ body: notice("O1") });
      expect(await pending()).toEqual([2]);
    });
  });

  describe("when pours use up one bottle and start another", () => {
    beforeEach(async () => {
      await ring(w, order({ id: "P1", sold: [["pour", 10]] }));
      await ring(w, order({ id: "P2", sold: [["pour", 6]] }));
    });
    it("then two opened bottles are drafted", async () => {
      expect(await pending()).toEqual([2]);
    });
    it("then the open bottle shows what is left", async () => {
      expect(await onShelf(w)).toMatchObject({ bottles: 0, openMl: 700 });
    });
    it("then the same pours again open no third bottle", async () => {
      await w.event.execute({ body: notice("P2") });
      expect(await pending()).toEqual([2]);
    });
  });

  it("given a sale that arrives after its month closed, then it is dated today for the open month", async () => {
    w.sqlite.exec("insert into period (id, org_id, facility_id, month, status) values ('p', 'a', 'a-dsp', '2026-11', 'closed')");
    await w.confirmSquare.execute({ who: w.owner(), mode: "bond", startsOn: "2026-11-01", locations: {}, targets: {} });
    await ring(w, order({ id: "LATE", at: new Date("2026-11-30T19:00:00Z"), sold: [["bottle", 1]] }));
    expect((await w.inputs.posSales("a"))[0].soldOn).toBe("2026-12-24");
  });
  it("then a tasting room can't be picked as the place bottles leave bond", async () => {
    await expect(w.confirmSquare.execute({ who: w.owner(), mode: "bond", startsOn: "2026-12-01", locations: { L1: "a-room" }, targets: {} })).rejects.toThrow("Pick the distillery");
  });
});
