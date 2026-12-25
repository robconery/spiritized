import type { SecretBox } from "../ai/ports";
import { NeedsReconnect, TryLater } from "../connections/model";
import type { Pause, SignInLink, TokenDesk } from "../connections/ports";
import type { Doc } from "../quickbooks/model/entries";
import { BooksRefused } from "../quickbooks/model/sync";
import type { Books, BooksEntries, BooksParties, ChartOfAccounts, MonthlyCosts, Refs } from "../quickbooks/ports";
import type { Clock, IdGen } from "../shared/ports";
import type { SquareItem, SquareLocation } from "../square/model/mapping";
import type { SquareOrder } from "../square/model/sales";
import type { SquareCatalog, SquareSales } from "../square/ports";

/** A clock a spec can move. */
export class MovingClock implements Clock {
  constructor(public at: Date) {}
  now() {
    return new Date(this.at);
  }
  forward(minutes: number) {
    this.at = new Date(this.at.getTime() + minutes * 60_000);
  }
}
export class CountingIds implements IdGen {
  private n = 0;
  next() {
    return `id-${++this.n}`;
  }
}
/** Lets other work run instead of sleeping. */
export class NoPause implements Pause {
  async wait() {
    await new Promise((r) => setTimeout(r, 1));
  }
}
export class PlainBox implements SecretBox {
  async seal(plain: string) {
    return `sealed(${plain})`;
  }
  async open(sealed: string) {
    const m = /^sealed\((.*)\)$/.exec(sealed);
    if (!m) throw new Error("not sealed by this box");
    return m[1];
  }
}

/** A provider that retires a refresh token the moment it is used, as Intuit does. */
export class FakeDesk implements TokenDesk, SignInLink {
  live = "refresh-1";
  refreshes = 0;
  revoked: string[] = [];
  exchanged: string[] = [];
  down = false;
  constructor(
    private readonly clock: Clock,
    private readonly o: { externalId: string | null; lifeMs: number },
  ) {}
  urlFor(state: string) {
    return `https://provider.test/authorize?state=${state}`;
  }
  private set(n: number) {
    return { access: `access-${n}`, refresh: this.live, expiresAt: new Date(this.clock.now().getTime() + this.o.lifeMs), refreshExpiresAt: null, externalId: this.o.externalId };
  }
  async exchange(code: string) {
    this.exchanged.push(code);
    return this.set(1);
  }
  async refresh(token: string) {
    await new Promise((r) => setTimeout(r, 3));
    if (this.down) throw new TryLater("down");
    if (token !== this.live) throw new NeedsReconnect("that refresh token was retired");
    this.refreshes++;
    this.live = `refresh-${this.refreshes + 1}`;
    return this.set(this.refreshes + 1);
  }
  async revoke(t: { refresh: string }) {
    if (this.down) throw new TryLater("down");
    this.revoked.push(t.refresh);
  }
}

/** A Square account: a menu, a till and its orders as Square has them now. */
export class FakeSquare implements SquareCatalog, SquareSales {
  orders = new Map<string, SquareOrder>();
  menu: Omit<SquareItem, "target">[] = [];
  places: Omit<SquareLocation, "facilityId">[] = [{ id: "L1", name: "Tasting room", timezone: "Pacific/Honolulu", active: true }];
  async locations() {
    return this.places;
  }
  async items() {
    return this.menu;
  }
  async order(_access: string, id: string) {
    return this.orders.get(id) ?? null;
  }
  async changed(_access: string, q: { locationIds: string[]; since: Date }) {
    return { orders: [...this.orders.values()].filter((o) => q.locationIds.includes(o.locationId) && o.changedAt >= q.since), cursor: null };
  }
}

/** A QuickBooks company that honours request ids, unique names and version numbers. */
export class FakeBooks implements ChartOfAccounts, BooksParties, BooksEntries {
  accounts = [
    { id: "1", name: "Sales of Product Income", type: "Income", subType: null },
    { id: "2", name: "Accounts Receivable (A/R)", type: "Accounts Receivable", subType: null },
    { id: "3", name: "Accounts Payable (A/P)", type: "Accounts Payable", subType: null },
    { id: "4", name: "Raw Materials Inventory", type: "Other Current Asset", subType: null },
    { id: "5", name: "Finished Goods Inventory", type: "Other Current Asset", subType: null },
    { id: "6", name: "Cost of Goods Sold", type: "Cost of Goods Sold", subType: null },
    { id: "7", name: "Federal Excise Tax", type: "Expense", subType: null },
    { id: "8", name: "Excise Tax Payable", type: "Other Current Liability", subType: null },
  ];
  customNumbers = true;
  entries: { id: string; realmId: string; doc: Doc; refs: Refs; version: number; voided: boolean }[] = [];
  parties: string[] = [];
  requests: string[] = [];
  private answered = new Map<string, { id: string; syncToken: string }>();
  /** What the next calls do: refuse, or take the entry and lose the answer. */
  trouble: ("lost-answer" | "down" | "no-token" | BooksRefused)[] = [];
  delay = 0;

  async read() {
    return { accounts: this.accounts, customNumbers: this.customNumbers };
  }
  private async once(realmId: string, requestId: string, work: () => { id: string; syncToken: string }) {
    if (this.delay) await new Promise((r) => setTimeout(r, this.delay));
    this.requests.push(requestId);
    const t = this.trouble.shift();
    if (t instanceof BooksRefused) throw t;
    if (t === "down") throw new TryLater("down");
    if (t === "no-token") throw new NeedsReconnect("token refused");
    const key = `${realmId}:${requestId}`;
    const answer = this.answered.get(key) ?? work();
    this.answered.set(key, answer);
    if (t === "lost-answer") throw new TryLater("timed out");
    return answer;
  }
  private party(name: string) {
    if (!this.parties.includes(name)) this.parties.push(name);
    return `party-${this.parties.indexOf(name) + 1}`;
  }
  async customer(_b: Books, p: { name: string }) {
    return this.party(p.name);
  }
  async vendor(_b: Books, p: { name: string }) {
    return this.party(p.name);
  }
  async salesItem(_b: Books, account: string) {
    return `item-${account}`;
  }
  create(b: Books, doc: Doc, refs: Refs, requestId: string) {
    return this.once(b.realmId, requestId, () => {
      const id = String(this.entries.length + 100);
      this.entries.push({ id, realmId: b.realmId, doc, refs, version: 0, voided: false });
      return { id, syncToken: "0" };
    });
  }
  private change(b: Books, at: { id: string; syncToken: string | null }, requestId: string, apply: (e: FakeBooks["entries"][number]) => void) {
    return this.once(b.realmId, requestId, () => {
      const e = this.entries.find((x) => x.id === at.id && x.realmId === b.realmId);
      if (!e) throw new BooksRefused("610", "Object Not Found");
      if (at.syncToken !== null && at.syncToken !== String(e.version)) throw new BooksRefused("5010", "Stale Object");
      e.version++;
      apply(e);
      return { id: e.id, syncToken: String(e.version) };
    });
  }
  replace(b: Books, at: { id: string; syncToken: string | null }, doc: Doc, _refs: Refs, requestId: string) {
    return this.change(b, at, requestId, (e) => (e.doc = doc));
  }
  void(b: Books, at: { id: string; syncToken: string | null }, requestId: string) {
    return this.change(b, at, requestId, (e) => (e.voided = true));
  }
}

export class FakeCosts implements MonthlyCosts {
  months = new Map<string, { cogsCents: number; complete: boolean }>();
  async forMonth(_orgId: string, facilityId: string, month: string) {
    return this.months.get(`${facilityId}:${month}`) ?? null;
  }
}
