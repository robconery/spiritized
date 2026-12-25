import { describe, expect, it } from "vitest";
import { bottleCost, costBook } from "../../core/costs/model";
import { sampleCompany } from "../../core/sample/model";
import { D1LedgerReader, D1SampleWriter } from "./distillery";
import { D1CostRateReader, D1OrderReader } from "./orders";
import { testDb } from "./testing/sqlite";

describe("the sample distillery", () => {
  let n = 0;
  const sample = sampleCompany({ ids: () => `x${++n}`, now: new Date("2026-12-25T20:00:00Z"), userId: "u1", userName: "Rob" });
  const t = testDb();
  t.sqlite.exec("insert into user (id, name, email, email_verified, created_at, updated_at) values ('u1', 'Rob', 'rob@example.com', 1, 0, 0)");
  const seeded = new D1SampleWriter(t.db).seed(sample);

  it("then it comes with an order to deliver", async () => {
    await seeded;
    expect((await new D1OrderReader(t.db).orders(sample.org.id)).map((o) => o.status)).toEqual(["open"]);
  });
  it("then every product has a full cost per bottle", async () => {
    await seeded;
    const book = costBook(await new D1LedgerReader(t.db).forOrg(sample.org.id), await new D1CostRateReader(t.db).forOrg(sample.org.id));
    expect(sample.skus.map((s) => bottleCost(book, s.id)?.missing.size)).toEqual([0, 0, 0]);
  });
});
