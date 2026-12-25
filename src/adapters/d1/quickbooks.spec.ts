import { beforeEach, describe, expect, it } from "vitest";
import { removalEvent } from "../../core/floor/model";
import { BooksRefused, MAX_ATTEMPTS } from "../../core/quickbooks/model/sync";
import { NotAllowed } from "../../core/tenancy/model";
import { connectedWorld, hasConnectionTables } from "./testing/connected";

type World = ReturnType<typeof connectedWorld>;
const ACCOUNTS = { sales: "1", receivable: "2", payable: "3", materials: "4", finished: "5", cogs: "6", exciseExpense: "7", excisePayable: "8" };

const customer = (w: World, org = "a") => w.sqlite.exec(`insert into customer (id, org_id, name, kind, terms_days, created_at) values ('c-${org}', '${org}', 'Beach Bar ${org}', 'restaurant', 30, 0)`);
const invoice = (w: World, id: string, status = "issued", org = "a", on = "2026-12-05") =>
  w.sqlite.prepare("insert into invoice (id, org_id, facility_id, number, customer_id, issued_on, due_on, status, lines, remove_taxpaid, created_by, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'x', 0)").run(id, org, `${org}-dsp`, Number(id.replace(/\D/g, "")), `c-${org}`, on, on, status, JSON.stringify([{ skuId: null, description: "Rum", qty: 2, unitCents: 1500 }]));

describe.runIf(hasConnectionTables)("sending entries to QuickBooks", () => {
  let w: World;
  const run = () => w.sync.execute({ orgId: "a", by: null });
  const link = (id: string, kind: "invoice" | "excise" | "cogs" | "bill" = "invoice") => w.links.one({ orgId: "a", realmId: "R1", kind, localId: id });
  beforeEach(async () => {
    w = connectedWorld();
    customer(w);
    await w.connect("quickbooks", "a", "R1");
    await w.readChart.execute({ orgId: "a", by: null });
  });
  const confirm = () => w.confirmMapping.execute({ who: { ...w.owner(), role: "bookkeeper" }, accounts: ACCOUNTS, startsOn: "2026-11-01" });

  it("given a mapping nobody confirmed, then nothing is sent", async () => {
    invoice(w, "i1");
    await run();
    expect(w.books.entries).toEqual([]);
  });
  it("then floor staff can't confirm the mapping", async () => {
    await expect(w.confirmMapping.execute({ who: { ...w.owner(), role: "staff" }, accounts: ACCOUNTS, startsOn: "2026-11-01" })).rejects.toBeInstanceOf(NotAllowed);
  });

  describe("given a confirmed mapping and an issued invoice", () => {
    beforeEach(async () => {
      await confirm();
      invoice(w, "i1");
    });

    it("then it is in QuickBooks after a sync", async () => {
      await run();
      expect(w.books.entries.map((e) => e.doc.type)).toEqual(["invoice"]);
    });
    it("then ten more syncs send it no more", async () => {
      for (let n = 0; n < 10; n++) await run();
      expect(w.books.entries).toHaveLength(1);
    });
    it("then two syncs at the same moment send it once", async () => {
      w.books.delay = 3;
      await Promise.all([run(), run(), run()]);
      expect([w.books.entries.length, w.books.requests.length]).toEqual([1, 1]);
    });
    it("then a draft invoice stays home", async () => {
      invoice(w, "i2", "draft");
      await run();
      expect(w.books.entries).toHaveLength(1);
    });
    it("then an invoice from before the start date stays home", async () => {
      invoice(w, "i3", "issued", "a", "2026-10-31");
      await run();
      expect(w.books.entries).toHaveLength(1);
    });
    it("then a company whose plan lapsed sends nothing", async () => {
      w.lapsed.add("a");
      await run();
      expect(w.books.entries).toEqual([]);
    });

    describe("when QuickBooks takes it but the answer is lost", () => {
      beforeEach(async () => {
        w.books.trouble = ["lost-answer"];
        await run();
      });
      it("then it waits before the next try", async () => {
        await run();
        expect(w.books.requests).toHaveLength(1);
      });
      it("then the next try uses the same request id", async () => {
        w.clock.forward(3);
        await run();
        expect(new Set(w.books.requests).size).toBe(1);
      });
      it("then QuickBooks holds it once", async () => {
        w.clock.forward(3);
        await run();
        expect(w.books.entries).toHaveLength(1);
      });
      it("then voiding it here meanwhile still voids the one QuickBooks took", async () => {
        w.sqlite.exec("update invoice set status = 'void'");
        w.clock.forward(3);
        await run();
        expect(w.books.entries.map((e) => e.voided)).toEqual([true]);
      });
    });

    describe("when QuickBooks refuses it", () => {
      beforeEach(async () => {
        w.books.trouble = [new BooksRefused("6140", "Duplicate Document Number Error")];
        await run();
      });
      it("then it is marked failed with the reason", async () => {
        expect(await link("i1")).toMatchObject({ failed: true, code: "6140" });
      });
      it("then it isn't sent again by itself", async () => {
        w.clock.forward(600);
        await run();
        expect(w.books.requests).toHaveLength(1);
      });
      it("then Try again sends it with a new request id", async () => {
        await w.retry.execute({ who: w.owner(), kind: "invoice", localId: "i1" });
        await run();
        expect([w.books.entries.length, new Set(w.books.requests).size]).toEqual([1, 2]);
      });
      it("then the next invoice still goes", async () => {
        invoice(w, "i2");
        await run();
        expect(w.books.entries).toHaveLength(1);
      });
      it("then another company can't press Try again on it", async () => {
        await w.connect("quickbooks", "b", "R2");
        await expect(w.retry.execute({ who: w.owner("b"), kind: "invoice", localId: "i1" })).rejects.toThrow("wasn't found");
      });
    });

    it("when QuickBooks stays down, then it gives up after six tries and says so", async () => {
      w.books.trouble = Array.from({ length: 20 }, () => "down" as const);
      for (let n = 0; n < 12; n++) {
        await run();
        w.clock.forward(65);
      }
      expect([(await link("i1"))?.code, w.books.requests.length]).toEqual(["gave-up", MAX_ATTEMPTS]);
    });

    it("when the token is turned down early, then it is refreshed and the entry goes through", async () => {
      w.books.trouble = ["no-token"];
      await run();
      expect([w.books.entries.length, w.desks.quickbooks.desk.refreshes]).toEqual([1, 1]);
    });
    it("when fresh tokens are turned down too, then the connection is marked broken", async () => {
      w.books.trouble = ["no-token", "no-token"];
      await run().catch(() => undefined);
      expect((await w.lookup.forOrg("a", "quickbooks"))?.broken).toContain("Connect it again");
    });

    describe("when it is voided after it went across", () => {
      beforeEach(async () => {
        await run();
        w.sqlite.exec("update invoice set status = 'void'");
      });
      it("then it is voided in QuickBooks", async () => {
        await run();
        expect(w.books.entries.map((e) => e.voided)).toEqual([true]);
      });
      it("then an invoice someone changed there is left alone", async () => {
        w.books.entries[0].version = 7;
        await run();
        expect([w.books.entries[0].voided, (await link("i1"))?.code]).toEqual([false, "5010"]);
      });
      it("then Try again voids it over their change", async () => {
        w.books.entries[0].version = 7;
        await run();
        await w.retry.execute({ who: w.owner(), kind: "invoice", localId: "i1" });
        await run();
        expect(w.books.entries[0].voided).toBe(true);
      });
    });

    it("when a different QuickBooks company is connected, then entries sent to the old one don't count for it", async () => {
      await run();
      await w.connect("quickbooks", "a", "R9");
      await w.readChart.execute({ orgId: "a", by: null });
      await confirm();
      await run();
      expect(w.books.entries.map((e) => e.realmId)).toEqual(["R1", "R9"]);
    });
    it("then another company's invoices never go to this QuickBooks", async () => {
      customer(w, "b");
      invoice(w, "i7", "issued", "b");
      await run();
      expect(w.books.entries).toHaveLength(1);
    });
  });

  describe("given bottles removed taxpaid in November", () => {
    const close = () => w.sqlite.exec("insert into period (id, org_id, facility_id, month, status) values ('p', 'a', 'a-dsp', '2026-11', 'closed')");
    beforeEach(async () => {
      await confirm();
      await w.post("a", [removalEvent({ id: "r1", facilityId: "a-dsp", at: new Date("2026-11-10T12:00:00Z"), sku: { id: "a-rum", orgId: "a", code: "R", name: "R", sizeMl: 750, proof: 80, priceCents: 0, casePack: 6 }, units: 600, channel: "pickup", note: null })]);
    });
    it("then excise waits until the month is closed", async () => {
      await run();
      expect(w.books.entries).toEqual([]);
    });
    it("then a closed month sends its excise, dated its last day", async () => {
      close();
      await run();
      expect(w.books.entries.map((e) => [e.doc.type, e.doc.on, e.doc.lines[0].cents])).toEqual([["journal", "2026-11-30", 25677]]);
    });
    it("then the cost of goods waits while a cost is missing", async () => {
      close();
      w.costs.months.set("a-dsp:2026-11", { cogsCents: 40000, complete: false });
      await run();
      expect(w.books.entries).toHaveLength(1);
    });

    describe("when the costs are complete", () => {
      beforeEach(async () => {
        close();
        w.costs.months.set("a-dsp:2026-11", { cogsCents: 40000, complete: true });
        await run();
      });
      const cogs = () => w.books.entries.filter((e) => e.doc.type === "journal" && e.doc.number?.startsWith("COGS"));
      it("then the cost of goods goes across", () => {
        expect(cogs().map((e) => e.doc.lines[0].cents)).toEqual([40000]);
      });
      it("then a corrected cost updates the same entry", async () => {
        w.costs.months.set("a-dsp:2026-11", { cogsCents: 45000, complete: true });
        await run();
        expect(cogs().map((e) => e.doc.lines[0].cents)).toEqual([45000]);
      });
    });
  });

  describe("given a supplier invoice", () => {
    const approve = () => {
      w.sqlite.prepare("insert into supplier_bill (id, org_id, facility_id, supplier, reference, billed_on, lines, created_by, created_at) values ('b1', 'a', 'a-dsp', 'Leeward Grain', 'LGS-1', '2026-12-06', ?, 'x', 0)").run(JSON.stringify([{ item: "Barley", qty: 2, unit: "bag", unitCents: 3450 }]));
      w.sqlite.prepare("insert into draft (id, org_id, facility_id, key, agent, month, params, status, created_at) values ('d1', 'a', 'a-dsp', 'cap:b1', 'capture', '2026-12', ?, ?, 0)").run(JSON.stringify({ billId: "b1", lines: [{ item: "Barley", qty: 2, unit: "bag", unitCents: 3500 }] }), status);
    };
    let status = "pending";
    beforeEach(confirm);
    it("then it stays home until its receipt is approved", async () => {
      status = "pending";
      approve();
      await run();
      expect(w.books.entries).toEqual([]);
    });
    it("then the approved receipt goes as a bill, with the price the person approved", async () => {
      status = "approved";
      approve();
      await run();
      expect(w.books.entries.map((e) => [e.doc.type, e.doc.lines[0].cents])).toEqual([["bill", 7000]]);
    });
  });
});
