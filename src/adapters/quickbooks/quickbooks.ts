import { ConnectionRefused, NeedsReconnect, TryLater } from "../../core/connections/model";
import type { SignInLink, TokenDesk } from "../../core/connections/ports";
import type { Doc, Party } from "../../core/quickbooks/model/entries";
import { BooksRefused } from "../../core/quickbooks/model/sync";
import type { Books, BooksEntries, BooksParties, ChartOfAccounts, MonthlyCosts, Refs } from "../../core/quickbooks/ports";
import type { Logger } from "../../core/shared/ports";

export type QboEnv = "sandbox" | "production";
export const QBO_HOSTS: Record<QboEnv, string> = { sandbox: "https://sandbox-quickbooks.api.intuit.com", production: "https://quickbooks.api.intuit.com" };
// From Intuit's discovery document: https://developer.api.intuit.com/.well-known/openid_configuration
const AUTHORIZE = "https://appcenter.intuit.com/connect/oauth2";
export const TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
export const REVOKE_URL = "https://developer.api.intuit.com/v2/oauth2/tokens/revoke";
export const QBO_SCOPE = "com.intuit.quickbooks.accounting";
/** The lowest version Intuit still answers with; older values are ignored. */
const MINOR_VERSION = "75";
const TIMEOUT_MS = 30_000;

async function send(url: string, init: RequestInit): Promise<{ status: number; json: Record<string, unknown>; tid: string | null }> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new TryLater("QuickBooks didn't answer. Try again in a minute.");
  }
  if (res.status === 429 || res.status >= 500) throw new TryLater("QuickBooks is busy. Try again in a minute.");
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown>, tid: res.headers.get("intuit_tid") };
}

/** Intuit's OAuth 2 endpoints. https://developer.intuit.com/app/developer/qbo/docs/develop/authentication-and-authorization/oauth-2.0 */
export class QuickBooksOAuth implements TokenDesk, SignInLink {
  constructor(private readonly o: { clientId: string; clientSecret: string; redirectUrl: string; now: () => Date }) {}

  urlFor(state: string) {
    return `${AUTHORIZE}?${new URLSearchParams({ client_id: this.o.clientId, response_type: "code", scope: QBO_SCOPE, redirect_uri: this.o.redirectUrl, state })}`;
  }
  exchange(code: string) {
    return this.tokens({ grant_type: "authorization_code", code, redirect_uri: this.o.redirectUrl }, () => new ConnectionRefused("QuickBooks didn't accept that sign-in. Press Connect again."));
  }
  refresh(refreshToken: string) {
    return this.tokens({ grant_type: "refresh_token", refresh_token: refreshToken }, () => new NeedsReconnect("QuickBooks refused the refresh token."));
  }
  async revoke(t: { refresh: string }) {
    const r = await send(REVOKE_URL, { method: "POST", headers: { ...this.basic(), Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify({ token: t.refresh }) });
    if (r.status === 400 || r.status === 401) throw new NeedsReconnect("QuickBooks no longer knows that token.");
    if (r.status !== 200) throw new Error(`QuickBooks answered ${r.status} to a revoke`);
  }

  private basic() {
    return { Authorization: `Basic ${btoa(`${this.o.clientId}:${this.o.clientSecret}`)}` };
  }
  private async tokens(grant: Record<string, string>, refused: () => Error) {
    const r = await send(TOKEN_URL, { method: "POST", headers: { ...this.basic(), Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(grant).toString() });
    const j = r.json as { access_token?: string; refresh_token?: string; expires_in?: number; x_refresh_token_expires_in?: number };
    if (r.status !== 200 || !j.access_token || !j.refresh_token || !j.expires_in) throw refused();
    const now = this.o.now().getTime();
    return { access: j.access_token, refresh: j.refresh_token, expiresAt: new Date(now + j.expires_in * 1000), refreshExpiresAt: j.x_refresh_token_expires_in ? new Date(now + j.x_refresh_token_expires_in * 1000) : null, externalId: null };
  }
}

/** US QuickBooks companies take Latin-1 text only, so an ʻokina becomes an apostrophe and a macron is dropped. */
export function latin(s: string): string {
  return [...s.replace(/[\u02BB\u02BC\u2018\u2019\u2032]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2010-\u2015]/g, "-").replace(/\u2026/g, "...")]
    .map((c) => (c.charCodeAt(0) <= 0xff && c.length === 1 ? c : c.normalize("NFKD").replace(/[^\u0020-\u007e]/g, "")))
    .join("");
}
/** Names can't hold colons, tabs or new lines. */
const displayName = (s: string) => latin(s).replace(/[:\t\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
const quoted = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
const dollars = (cents: number) => Math.round(cents) / 100;
const ref = (value: string) => ({ value });

/** The JSON QuickBooks takes for a document. */
export function payload(doc: Doc, refs: Refs): Record<string, unknown> {
  const base = { TxnDate: doc.on, PrivateNote: latin(doc.memo).slice(0, 4000), ...(doc.number && refs.sendNumber ? { DocNumber: latin(doc.number) } : {}) };
  if (doc.type === "invoice")
    return {
      ...base,
      DueDate: doc.due,
      CustomerRef: ref(refs.partyId as string),
      Line: doc.lines.map((l) => ({ Amount: dollars(l.cents), Description: latin(l.description).slice(0, 4000), DetailType: "SalesItemLineDetail", SalesItemLineDetail: { ItemRef: ref(refs.itemId as string), Qty: l.qty, UnitPrice: dollars(l.unitCents) } })),
    };
  if (doc.type === "bill")
    return {
      ...base,
      VendorRef: ref(refs.partyId as string),
      APAccountRef: ref(doc.payableAccountId),
      Line: doc.lines.map((l) => ({ Amount: dollars(l.cents), Description: latin(l.description).slice(0, 4000), DetailType: "AccountBasedExpenseLineDetail", AccountBasedExpenseLineDetail: { AccountRef: ref(l.accountId) } })),
    };
  return { ...base, Line: doc.lines.map((l) => ({ Amount: dollars(l.cents), Description: latin(l.description).slice(0, 4000), DetailType: "JournalEntryLineDetail", JournalEntryLineDetail: { PostingType: l.side, AccountRef: ref(l.accountId) } })) };
}

const PATHS = { invoice: ["invoice", "Invoice"], bill: ["bill", "Bill"], journal: ["journalentry", "JournalEntry"] } as const;
type Saved = { Id: string; SyncToken: string };

/** QuickBooks Online's Accounting API. https://developer.intuit.com/app/developer/qbo/docs/learn/rest-api-features */
export class QuickBooksApi implements ChartOfAccounts, BooksParties, BooksEntries {
  constructor(
    private readonly env: QboEnv,
    private readonly log: Logger,
  ) {}

  private async call<T>(b: Books, method: "GET" | "POST", path: string, query: Record<string, string>, body?: unknown): Promise<T> {
    const q = new URLSearchParams({ ...query, minorversion: MINOR_VERSION });
    const r = await send(`${QBO_HOSTS[this.env]}/v3/company/${encodeURIComponent(b.realmId)}/${path}?${q}`, {
      method,
      headers: { Authorization: `Bearer ${b.access}`, Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (r.status === 401 || r.status === 403) throw new NeedsReconnect("QuickBooks refused the access token.");
    const e = (r.json.Fault as { Error?: { code?: string; Message?: string; Detail?: string }[] } | undefined)?.Error?.[0];
    if (r.status >= 400 || e) {
      // Intuit's support asks for this id.
      this.log.warn("quickbooks refused a request", { path, status: r.status, code: e?.code ?? null, intuit_tid: r.tid });
      const code = (e?.code ?? String(r.status)).replace(/^0+(?=\d)/, "");
      if (code === "3001") throw new TryLater("QuickBooks is busy. Try again in a minute.");
      throw new BooksRefused(code, e?.Detail || e?.Message || `QuickBooks answered ${r.status}`);
    }
    return r.json as T;
  }

  private async find<T>(b: Books, query: string, entity: string): Promise<T[]> {
    return ((await this.call<{ QueryResponse?: Record<string, T[]> }>(b, "GET", "query", { query })).QueryResponse?.[entity] ?? []) as T[];
  }

  async read(b: Books) {
    const accounts = [];
    for (let start = 1; start <= 5000; start += 1000) {
      const page = await this.find<{ Id: string; Name: string; FullyQualifiedName?: string; AccountType: string; AccountSubType?: string }>(b, `select * from Account where Active = true startposition ${start} maxresults 1000`, "Account");
      accounts.push(...page.map((a) => ({ id: a.Id, name: a.FullyQualifiedName ?? a.Name, type: a.AccountType, subType: a.AccountSubType ?? null })));
      if (page.length < 1000) break;
    }
    const [prefs] = await this.find<{ SalesFormsPrefs?: { CustomTxnNumbers?: boolean } }>(b, "select * from Preferences", "Preferences");
    return { accounts, customNumbers: prefs?.SalesFormsPrefs?.CustomTxnNumbers === true };
  }

  customer(b: Books, p: Party) {
    return this.party(b, "Customer", p, "customer");
  }
  vendor(b: Books, p: Party) {
    return this.party(b, "Vendor", p, "supplier");
  }

  /** Customers, suppliers and employees share one set of names, so a name already taken gets a word after it. */
  private async party(b: Books, entity: "Customer" | "Vendor", p: Party, word: string): Promise<string> {
    const name = displayName(p.name);
    const lookFor = async (n: string) => (await this.find<{ Id: string }>(b, `select * from ${entity} where DisplayName = '${quoted(n)}'`, entity))[0]?.Id;
    const add = async (n: string) => (await this.call<Record<string, Saved>>(b, "POST", entity.toLowerCase(), {}, { DisplayName: n, ...(p.email ? { PrimaryEmailAddr: { Address: p.email } } : {}) }))[entity].Id;
    const second = `${name.slice(0, 88)} (${word})`;
    const found = (await lookFor(name)) ?? (await lookFor(second));
    if (found) return found;
    try {
      return await add(name);
    } catch (err) {
      if (!(err instanceof BooksRefused) || err.code !== "6240") throw err;
      // Taken since we looked, by another request for the same party, or by the other kind.
      return (await lookFor(name)) ?? (await add(second));
    }
  }

  /** Invoice lines have to name an item. One service item per income account carries them all; the line says what was sold. */
  async salesItem(b: Books, incomeAccountId: string) {
    const name = `Proofline sales ${incomeAccountId}`;
    const look = async () => (await this.find<{ Id: string }>(b, `select * from Item where Name = '${quoted(name)}'`, "Item"))[0]?.Id;
    const found = await look();
    if (found) return found;
    try {
      return (await this.call<{ Item: Saved }>(b, "POST", "item", {}, { Name: name, Type: "Service", IncomeAccountRef: ref(incomeAccountId) })).Item.Id;
    } catch (err) {
      const now = err instanceof BooksRefused && err.code === "6240" ? await look() : undefined;
      if (now) return now;
      throw err;
    }
  }

  async create(b: Books, doc: Doc, refs: Refs, requestId: string) {
    const [path, entity] = PATHS[doc.type];
    const saved = (await this.call<Record<string, Saved>>(b, "POST", path, { requestid: requestId }, payload(doc, refs)))[entity];
    return { id: saved.Id, syncToken: saved.SyncToken };
  }

  async replace(b: Books, at: { id: string; syncToken: string | null }, doc: Doc, refs: Refs, requestId: string) {
    const [path, entity] = PATHS[doc.type];
    const syncToken = at.syncToken ?? (await this.current(b, path, entity, at.id));
    const saved = (await this.call<Record<string, Saved>>(b, "POST", path, { requestid: requestId }, { ...payload(doc, refs), Id: at.id, SyncToken: syncToken, sparse: false }))[entity];
    return { id: saved.Id, syncToken: saved.SyncToken };
  }

  async void(b: Books, at: { id: string; syncToken: string | null }, requestId: string) {
    const syncToken = at.syncToken ?? (await this.current(b, "invoice", "Invoice", at.id));
    const saved = (await this.call<{ Invoice: Saved }>(b, "POST", "invoice", { operation: "void", requestid: requestId }, { Id: at.id, SyncToken: syncToken })).Invoice;
    return { id: saved.Id, syncToken: saved.SyncToken };
  }

  private async current(b: Books, path: string, entity: string, id: string) {
    return (await this.call<Record<string, Saved>>(b, "GET", `${path}/${encodeURIComponent(id)}`, {}))[entity].SyncToken;
  }
}

/** Null Object until costing lands: no month has a cost of goods yet, so those entries wait and say why. */
export class NoCostsYet implements MonthlyCosts {
  async forMonth() {
    return null;
  }
}
