import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectionRefused, NeedsReconnect, TryLater } from "../../core/connections/model";
import type { InvoiceDoc, JournalDoc } from "../../core/quickbooks/model/entries";
import { BooksRefused } from "../../core/quickbooks/model/sync";
import { QuickBooksApi, QuickBooksOAuth, latin, payload } from "./quickbooks";

const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };
const b = { realmId: "1234", access: "t" };
/** Answers in order and remembers what was asked. */
function fakeFetch(...answers: { status?: number; json?: unknown }[]) {
  const asked: { url: URL; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    asked.push({ url: new URL(url), init });
    const a = answers.shift() ?? { status: 500 };
    return new Response(JSON.stringify(a.json ?? {}), { status: a.status ?? 200 });
  });
  return asked;
}
afterEach(() => {
  vi.unstubAllGlobals();
});
// Shape from Intuit's REST docs: Fault.Error[] with code, Message and Detail.
const fault = (code: string, Detail = "detail") => ({ Fault: { Error: [{ Message: "message", Detail, code }], type: "ValidationFault" }, time: "2026-12-24T12:00:00.000-08:00" });

const invoice: InvoiceDoc = { type: "invoice", customer: { localId: "c", name: "Pōhaku Bar", email: null }, number: "SDC-1041", on: "2026-12-01", due: "2026-12-31", lines: [{ description: "Silver Rum 750 mL", qty: 12, unitCents: 1650, cents: 19800 }], incomeAccountId: "1", memo: "Proofline invoice SDC-1041" };
const journal: JournalDoc = { type: "journal", number: "EXCISE 2026-11", on: "2026-11-30", memo: "Federal excise", lines: [{ side: "Debit", accountId: "7", cents: 12345, description: "x" }, { side: "Credit", accountId: "8", cents: 12345, description: "x" }] };
const refs = { partyId: "15", itemId: "20", sendNumber: true };

describe("signing in to QuickBooks", () => {
  const desk = new QuickBooksOAuth({ clientId: "id", clientSecret: "shh", redirectUrl: "https://proofline.tools/api/quickbooks/callback", now: () => new Date("2026-12-24T20:00:00Z") });
  it("then it asks for the accounting scope", () => {
    expect(new URL(desk.urlFor("s")).searchParams.get("scope")).toBe("com.intuit.quickbooks.accounting");
  });
  it("given a refresh, then the new refresh token is the one returned", async () => {
    fakeFetch({ json: { token_type: "bearer", expires_in: 3600, refresh_token: "r2", x_refresh_token_expires_in: 8640000, access_token: "a2" } });
    expect(await desk.refresh("r1")).toEqual({ access: "a2", refresh: "r2", expiresAt: new Date("2026-12-24T21:00:00Z"), refreshExpiresAt: new Date("2027-04-03T20:00:00Z"), externalId: null });
  });
  it("given invalid_grant on a refresh, then the connection needs making again", async () => {
    fakeFetch({ status: 400, json: { error: "invalid_grant" } });
    await expect(desk.refresh("r1")).rejects.toBeInstanceOf(NeedsReconnect);
  });
  it("given a used code, then the person starts again", async () => {
    fakeFetch({ status: 400, json: { error: "invalid_grant" } });
    await expect(desk.exchange("c")).rejects.toBeInstanceOf(ConnectionRefused);
  });
});

describe("the JSON for an entry", () => {
  it("given an invoice, then amounts are dollars and the line names an item", () => {
    expect(payload(invoice, refs)).toEqual({
      TxnDate: "2026-12-01",
      DueDate: "2026-12-31",
      DocNumber: "SDC-1041",
      PrivateNote: "Proofline invoice SDC-1041",
      CustomerRef: { value: "15" },
      Line: [{ Amount: 198, Description: "Silver Rum 750 mL", DetailType: "SalesItemLineDetail", SalesItemLineDetail: { ItemRef: { value: "20" }, Qty: 12, UnitPrice: 16.5 } }],
    });
  });
  it("given a company that numbers its own invoices, then no number is sent", () => {
    expect(payload(invoice, { ...refs, sendNumber: false })).not.toHaveProperty("DocNumber");
  });
  it("given a journal entry, then the two sides balance", () => {
    const lines = payload(journal, refs).Line as { Amount: number; JournalEntryLineDetail: { PostingType: string; AccountRef: { value: string } } }[];
    expect(lines.map((l) => [l.JournalEntryLineDetail.PostingType, l.JournalEntryLineDetail.AccountRef.value, l.Amount])).toEqual([["Debit", "7", 123.45], ["Credit", "8", 123.45]]);
  });
  it("given Hawaiian spelling, then it becomes text QuickBooks can store", () => {
    expect(latin("Kauaʻi “Pōhaku” – rum")).toBe(`Kaua'i "Pohaku" - rum`);
  });
});

describe("talking to QuickBooks", () => {
  const api = new QuickBooksApi("sandbox", quiet);
  it("given a new entry, then the request id is in the address", async () => {
    const asked = fakeFetch({ json: { Invoice: { Id: "130", SyncToken: "0" } } });
    await api.create(b, invoice, refs, "req-1");
    expect(`${asked[0].url.origin}${asked[0].url.pathname} ${asked[0].url.searchParams.get("requestid")} ${asked[0].url.searchParams.get("minorversion")}`).toBe("https://sandbox-quickbooks.api.intuit.com/v3/company/1234/invoice req-1 75");
  });
  it("given a voided invoice, then the void operation gets its id and version", async () => {
    const asked = fakeFetch({ json: { Invoice: { Id: "130", SyncToken: "1" } } });
    await api.void(b, { id: "130", syncToken: "0" }, "req-2");
    expect([asked[0].url.searchParams.get("operation"), JSON.parse(String(asked[0].init.body))]).toEqual(["void", { Id: "130", SyncToken: "0" }]);
  });
  it("given a refusal, then the code comes through", async () => {
    fakeFetch({ status: 400, json: fault("6140") });
    await expect(api.create(b, invoice, refs, "r")).rejects.toMatchObject({ code: "6140" });
  });
  it("given a fault inside a 200, then it is still a refusal", async () => {
    fakeFetch({ json: fault("6000") });
    await expect(api.create(b, invoice, refs, "r")).rejects.toBeInstanceOf(BooksRefused);
  });
  it("given a rate limit, then it says to try later", async () => {
    fakeFetch({ status: 429 });
    await expect(api.create(b, invoice, refs, "r")).rejects.toBeInstanceOf(TryLater);
  });
  it("given a refused token, then the connection is looked at", async () => {
    fakeFetch({ status: 401, json: fault("3200") });
    await expect(api.create(b, invoice, refs, "r")).rejects.toBeInstanceOf(NeedsReconnect);
  });
  it("given a name with an apostrophe, then the query escapes it", async () => {
    const asked = fakeFetch({ json: { QueryResponse: { Customer: [{ Id: "7" }] } } });
    await api.customer(b, { localId: "c", name: "Adam's Bar", email: null });
    expect(asked[0].url.searchParams.get("query")).toBe("select * from Customer where DisplayName = 'Adam\\'s Bar'");
  });
  it("given a customer with a supplier's name, then the customer gets a word after it", async () => {
    const none = { json: { QueryResponse: {} } };
    const asked = fakeFetch(none, none, { status: 400, json: fault("6240") }, none, { json: { Customer: { Id: "9", SyncToken: "0" } } });
    await api.customer(b, { localId: "c", name: "North Shore Market", email: null });
    expect(JSON.parse(String(asked[4].init.body)).DisplayName).toBe("North Shore Market (customer)");
  });
  it("given the chart and preferences, then it knows whether numbers may be sent", async () => {
    fakeFetch({ json: { QueryResponse: { Account: [{ Id: "1", Name: "Sales", FullyQualifiedName: "Income:Sales", AccountType: "Income" }] } } }, { json: { QueryResponse: { Preferences: [{ SalesFormsPrefs: { CustomTxnNumbers: true } }] } } });
    expect(await api.read(b)).toEqual({ accounts: [{ id: "1", name: "Income:Sales", type: "Income", subType: null }], customNumbers: true });
  });
});
