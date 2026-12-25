import { describe, expect, it } from "vitest";
import { FakeBooks } from "../testing/connections";
import { checkMapping, lineAccount, proposeMapping } from "./model/accounts";
import type { Entry, InvoiceDoc } from "./model/entries";
import { type Link, explain, nextStep, nextTry, rowOf } from "./model/sync";

const chart = new FakeBooks().accounts;
const all = { sales: "1", receivable: "2", payable: "3", materials: "4", finished: "5", cogs: "6", exciseExpense: "7", excisePayable: "8" };

describe("proposing accounts", () => {
  it("given a distillery's chart, then every kind of entry finds its account", () => {
    expect(proposeMapping(chart)).toEqual(all);
  });
  it("given no excise accounts, then none is guessed", () => {
    expect(proposeMapping([...chart.slice(0, 6), { id: "9", name: "Credit Card Fees Owed", type: "Other Current Liability", subType: null }]).excisePayable).toBeNull();
  });
  it("given an account of the wrong type, then it can't be confirmed", () => {
    expect(() => checkMapping({ ...all, sales: "6" }, chart)).toThrow("Pick the account for sales income");
  });
  it("given a missing account, then the message says what to add in QuickBooks", () => {
    expect(() => checkMapping({ ...all, excisePayable: undefined }, chart)).toThrow("Excise tax payable");
  });
  it("given a bill line naming a real account, then the line goes there", () => {
    expect(lineAccount("federal excise tax", all, chart)).toBe("7");
  });
  it("given a bill line naming nothing QuickBooks has, then it goes to raw materials", () => {
    expect(lineAccount("Freight", all, chart)).toBe("4");
  });
});

const now = new Date("2026-12-24T20:00:00Z");
const doc: InvoiceDoc = { type: "invoice", customer: { localId: "c", name: "Bar", email: null }, number: "A-1", on: "2026-12-01", due: "2026-12-31", lines: [{ description: "Rum", qty: 1, unitCents: 100, cents: 100 }], incomeAccountId: "1", memo: "" };
const entry = (e: Partial<Entry> = {}): Entry => ({ kind: "invoice", localId: "i1", title: "Invoice A-1", who: "Bar", on: "2026-12-01", cents: 100, want: "post", waiting: null, doc, ...e });
const link = (l: Partial<Link> = {}): Link => ({ orgId: "a", realmId: "R", kind: "invoice", localId: "i1", qboId: null, syncToken: null, fingerprint: null, requestId: null, attempts: 0, nextTryAt: null, failed: false, code: null, detail: null, syncedAt: null, claim: null, claimUntil: null, ...l });

describe("what an entry needs next", () => {
  it("given a new invoice, then it is sent", () => {
    expect(nextStep(entry(), undefined, now)).toBe("create");
  });
  it("given an invoice voided before it was ever sent, then nothing", () => {
    expect(nextStep(entry({ want: "void" }), undefined, now)).toBeNull();
  });
  it("given an invoice voided while its first try is unanswered, then it is found again first", () => {
    expect(nextStep(entry({ want: "void" }), link({ requestId: "r1", attempts: 1 }), now)).toBe("create");
  });
  it("given a voided invoice QuickBooks holds, then it is voided there", () => {
    expect(nextStep(entry({ want: "void" }), link({ qboId: "100", fingerprint: "x" }), now)).toBe("void");
  });
  it("given a failed entry, then it waits for a person", () => {
    expect(nextStep(entry(), link({ failed: true }), now)).toBeNull();
  });
  it("given a pause that isn't over, then not yet", () => {
    expect(nextStep(entry(), link({ requestId: "r", nextTryAt: new Date(now.getTime() + 1) }), now)).toBeNull();
  });
  it("given more tries, then the pause doubles", () => {
    expect([1, 2, 3].map((n) => (nextTry(n, now).getTime() - now.getTime()) / 60_000)).toEqual([2, 4, 8]);
  });
  it("given many tries, then the pause is an hour at most", () => {
    expect((nextTry(20, now).getTime() - now.getTime()) / 60_000).toBe(60);
  });
});

describe("the status of an entry in plain words", () => {
  it("given a number already used, then it says so", () => {
    expect(rowOf(entry(), link({ failed: true, code: "6140" }), now)?.note).toContain("already has an invoice");
  });
  it("given closed books, then the fix names the closing date", () => {
    expect(explain("6210", "", entry()).fix).toContain("closing date");
  });
  it("given a code nobody planned for, then QuickBooks' own words are shown", () => {
    expect(explain("9999", "Something odd", entry()).reason).toContain("Something odd");
  });
  it("given a synced receipt undone here, then a person is told to delete the bill", () => {
    expect(rowOf(entry({ kind: "bill", want: "gone" }), link({ kind: "bill", qboId: "5" }), now)?.fix).toContain("Delete the bill");
  });
  it("given nothing to send, then there is no line for it", () => {
    expect(rowOf(entry({ want: "void" }), undefined, now)).toBeNull();
  });
});
