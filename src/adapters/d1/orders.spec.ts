import { beforeEach, describe, expect, it } from "vitest";
import { type Actor, RecordEntry } from "../../core/floor/commands";
import { caseGoods } from "../../core/ledger/model";
import { AssignPriceList, CancelOrder, DeliverOrder, SaveOrder, SavePriceList } from "../../core/orders/commands";
import { freeUnits, lotsOf } from "../../core/orders/model";
import { AddCustomer } from "../../core/sales/commands";
import { FixedClock } from "../../core/testing/fakes";
import { D1CustomerWriter, D1EventLog, D1InvoiceWriter, D1LedgerReader, D1PeriodReader, D1PlantReader, D1SalesReader } from "./distillery";
import { D1OrderReader, D1OrderWriter, D1PriceListWriter } from "./orders";
import { testDb } from "./testing/sqlite";

const who: Actor = { orgId: "o1", userId: "u1", name: "Vindi", role: "bookkeeper" };
const clock = new FixedClock(new Date("2026-12-25T20:00:00Z"));
const CASES = "cases:f1:s1";

async function setup() {
  const t = testDb();
  t.sqlite.exec("insert into org (id, name, owner_id, created_at) values ('o1', 'Garden Isle', 'u1', 0)");
  t.sqlite.exec("insert into facility (id, org_id, name, kind, created_at) values ('f1', 'o1', 'Still house', 'dsp', 0)");
  t.sqlite.exec("insert into sku (id, org_id, code, name, size_ml, proof, price_cents, created_at) values ('s1', 'o1', 'BRB-750', 'Bourbon', 750, 90, 3000, 0)");
  let n = 0;
  const ids = { next: () => `id${++n}` };
  const [log, ledger, periods, plant, sales, invoices] = [new D1EventLog(t.db), new D1LedgerReader(t.db), new D1PeriodReader(t.db), new D1PlantReader(t.db), new D1SalesReader(t.db), new D1InvoiceWriter(t.db)];
  const [orders, writer, lists] = [new D1OrderReader(t.db), new D1OrderWriter(t.db), new D1PriceListWriter(t.db)];
  const record = new RecordEntry({ log, periods, plant, clock });
  const run = (id: string, day: string, units: number) => ({ id, facilityId: "f1", type: "bottled" as const, happenedAt: new Date(`${day}T18:00:00Z`), fromAccount: "processing" as const, toAccount: "processing" as const, fromHolder: null, toHolder: CASES, wineGallons: 1, proof: 90, proofGallons: 1, batchId: null, skuId: "s1", units, note: null, data: null, reverses: null });
  await record.execute({ who, events: [run("old", "2026-10-01", 60), run("new", "2026-11-01", 60)] });
  const customerId = await new AddCustomer({ customers: new D1CustomerWriter(t.db), ids, clock }).execute({ who, name: "Makai Distribution", kind: "distributor", email: null, phone: null, address: null, terms: 30 });
  const lots = async () => lotsOf(await ledger.forOrg("o1"), (await plant.forOrg("o1")).skus, await orders.orders("o1"));
  return {
    customerId, lots, ledger, sales, orders, writer,
    save: new SaveOrder({ orders, sales, plant, ledger, writer, ids, clock }),
    cancel: new CancelOrder({ orders, writer }),
    deliver: new DeliverOrder({ orders, sales, plant, ledger, writer, invoices, record, clock }),
    list: new SavePriceList({ orders, plant, writer: lists, ids }),
    assign: new AssignPriceList({ orders, sales, writer: lists }),
  };
}

describe("an order for a distributor", () => {
  let s: Awaited<ReturnType<typeof setup>>;
  const order = (units: number, lotId: string | null = null) => ({ who, id: null, facilityId: "f1", customerId: s.customerId, orderedOn: "2026-12-20", wantedOn: null, notes: null, lines: [{ skuId: "s1", units, unitCents: null, lotId }] });
  const line = async () => (await s.orders.orders("o1"))[0].lines[0];
  beforeEach(async () => {
    s = await setup();
  });

  it("then the oldest lot is reserved first", async () => {
    await s.save.execute(order(80));
    expect((await line()).lots).toEqual([{ lotId: "old", units: 60 }, { lotId: "new", units: 20 }]);
  });
  it("then a person can pick the lot", async () => {
    await s.save.execute(order(10, "new"));
    expect((await line()).lots).toEqual([{ lotId: "new", units: 10 }]);
  });
  it("then the next order can't take the same bottles", async () => {
    await s.save.execute(order(80));
    await expect(s.save.execute(order(50))).rejects.toThrow("Only 40 bottles of Bourbon are free.");
  });
  it("then a changed order can use its own bottles again", async () => {
    const id = await s.save.execute(order(80));
    await s.save.execute({ ...order(120), id });
    expect((await line()).units).toBe(120);
  });
  it("then cancelling frees the bottles", async () => {
    const id = await s.save.execute(order(80));
    await s.cancel.execute({ who, id });
    expect(freeUnits(await s.lots(), "f1", "s1")).toBe(120);
  });
  it("then the customer's price list sets the price", async () => {
    const listId = await s.list.execute({ who, id: null, name: "Distributors", prices: { s1: 2200 } });
    await s.assign.execute({ who, customerId: s.customerId, listId });
    await s.save.execute(order(6));
    expect((await line()).unitCents).toBe(2200);
  });
  it("then the floor can't write one", async () => {
    await expect(s.save.execute({ ...order(6), who: { ...who, role: "staff" } })).rejects.toThrow(/role/);
  });

  describe("given it is delivered", () => {
    let id: string;
    beforeEach(async () => {
      id = await s.save.execute(order(80));
      await s.deliver.execute({ who, id, deliveredOn: "2026-12-24" });
    });
    it("then the bottles left bond", async () => expect(caseGoods(await s.ledger.forOrg("o1")).get(CASES)).toBe(40));
    it("then the removal carries its proof gallons for excise", async () => expect((await s.ledger.forOrg("o1")).find((e) => e.type === "removed_taxpaid")?.proofGallons).toBe(14.27));
    it("then the invoice is issued on the customer's terms", async () => expect((await s.sales.invoices("o1"))[0]).toMatchObject({ status: "issued", dueOn: "2027-01-23", lines: [{ qty: 80, unitCents: 3000 }] }));
    it("then nothing is reserved any more", async () => expect((await s.lots()).map((l) => [l.left, l.reserved])).toEqual([[0, 0], [40, 0]]));
    it("then it can't be delivered twice", async () => {
      await expect(s.deliver.execute({ who, id, deliveredOn: "2026-12-24" })).rejects.toThrow("already delivered");
    });
  });

  describe("given delivery stopped before the order was closed", () => {
    it("then the second try adds nothing twice", async () => {
      const id = await s.save.execute(order(80));
      const settle = s.writer.settle.bind(s.writer);
      s.writer.settle = () => Promise.reject(new Error("the connection dropped"));
      await s.deliver.execute({ who, id, deliveredOn: "2026-12-24" }).catch(() => undefined);
      s.writer.settle = settle;
      await s.deliver.execute({ who, id, deliveredOn: "2026-12-24" });
      expect([(await s.sales.invoices("o1")).length, caseGoods(await s.ledger.forOrg("o1")).get(CASES)]).toEqual([1, 40]);
    });
  });
});
