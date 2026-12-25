import type { DraftReader, InputsReader } from "../agents/queries";
import type { PeriodReader } from "../close/queries";
import type { OpenAccess } from "../connections/commands";
import { ConnectionRefused, NeedsReconnect, TryLater, withAccess } from "../connections/model";
import type { ConnectionLookup } from "../connections/queries";
import type { Actor } from "../floor/commands";
import { InvalidEntry } from "../ledger/model";
import type { LedgerReader } from "../ledger/queries";
import type { PlantReader } from "../plant/queries";
import type { SalesReader } from "../sales/queries";
import type { Clock, IdGen } from "../shared/ports";
import { must } from "../tenancy/model";
import type { OrgProfile } from "../tenancy/queries";
import { type AccountKey, checkMapping } from "./model/accounts";
import { type Doc, type Entry, type EntryKind, VOIDED, fingerprint, monthsFor, wantedEntries } from "./model/entries";
import { BooksRefused, type Link, MAX_ATTEMPTS, SEND_CLAIM_MS, STALE_PARTY, type Step, nextStep, nextTry } from "./model/sync";
import type { Books, BooksEntries, BooksParties, BooksSetupWriter, ChartOfAccounts, LinkClaims, LinkNotes, MonthlyCosts, Refs } from "./ports";
import type { BooksSetup, BooksSetupReader, LinkReader } from "./queries";

/** Reads the chart of accounts from the connected QuickBooks company. A confirmed mapping stays. */
export class ReadChart {
  constructor(private readonly d: { access: OpenAccess; connections: ConnectionLookup; chart: ChartOfAccounts; writer: BooksSetupWriter; clock: Clock }) {}
  /** `by` is the person who asked, or null right after connecting. */
  async execute(input: { orgId: string; by: Actor | null }): Promise<void> {
    if (input.by) must(input.by, "approve");
    const c = await this.d.connections.forOrg(input.orgId, "quickbooks");
    if (!c) throw new ConnectionRefused("Connect QuickBooks first.");
    const got = await withAccess(this.d.access, { orgId: input.orgId, provider: "quickbooks" }, (access) => this.d.chart.read({ realmId: c.externalId, access }));
    await this.d.writer.readChart({ orgId: input.orgId, realmId: c.externalId, ...got, at: this.d.clock.now() });
  }
}

/** The back office confirms which accounts entries go to and from which day. Nothing syncs before this. */
export class ConfirmMapping {
  constructor(private readonly d: { connections: ConnectionLookup; setups: BooksSetupReader; writer: BooksSetupWriter; clock: Clock }) {}
  async execute(input: { who: Actor; accounts: Partial<Record<AccountKey, string>>; startsOn: string }): Promise<void> {
    must(input.who, "approve");
    const c = await this.d.connections.forOrg(input.who.orgId, "quickbooks");
    const setup = c && (await this.d.setups.setup(input.who.orgId, c.externalId));
    if (!setup) throw new ConnectionRefused("Connect QuickBooks first.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn) || Number.isNaN(Date.parse(input.startsOn))) throw new InvalidEntry("Pick the first day to send.");
    const mapping = checkMapping(input.accounts, setup.chart);
    await this.d.writer.confirm({ orgId: input.who.orgId, realmId: setup.realmId, mapping, startsOn: input.startsOn, by: input.who.name, at: this.d.clock.now() });
  }
}

/** Puts a failed entry back in line. */
export class RetryEntry {
  constructor(private readonly d: { connections: ConnectionLookup; links: LinkReader; notes: LinkNotes }) {}
  async execute(input: { who: Actor; kind: EntryKind; localId: string }): Promise<void> {
    must(input.who, "approve");
    const c = await this.d.connections.forOrg(input.who.orgId, "quickbooks");
    if (!c) throw new ConnectionRefused("Connect QuickBooks first.");
    const l = await this.d.links.one({ orgId: input.who.orgId, realmId: c.externalId, kind: input.kind, localId: input.localId });
    if (!l) throw new InvalidEntry("That entry wasn't found.");
    await this.d.notes.tryAgain({ orgId: l.orgId, realmId: l.realmId, kind: l.kind, localId: l.localId }, { newEntry: l.code === "610", anyVersion: l.code === "5010" });
  }
}

/** Sends at most this many entries in one go; the timer takes the rest. */
const PER_RUN = 20;

type Sent = Pick<Link, "qboId" | "syncToken" | "fingerprint">;

/**
 * Sends a company's own entries to its own QuickBooks, once an owner has connected it and the
 * back office has confirmed the mapping. It adds, updates and voids entries. It never pays or files.
 */
export class SyncBooks {
  constructor(
    private readonly d: {
      access: OpenAccess;
      connections: ConnectionLookup;
      setups: BooksSetupReader;
      links: LinkReader;
      claims: LinkClaims;
      notes: LinkNotes;
      parties: BooksParties;
      entries: BooksEntries;
      costs: MonthlyCosts;
      sales: SalesReader;
      drafts: DraftReader;
      inputs: InputsReader;
      ledger: LedgerReader;
      periods: PeriodReader;
      plant: PlantReader;
      profile: OrgProfile;
      writable: (orgId: string) => Promise<boolean>;
      ids: IdGen;
      clock: Clock;
    },
  ) {}

  async execute(input: { orgId: string; by: Actor | null }): Promise<void> {
    if (input.by) must(input.by, "approve");
    const { orgId } = input;
    const c = await this.d.connections.forOrg(orgId, "quickbooks");
    const setup = c && (await this.d.setups.setup(orgId, c.externalId));
    if (!c || c.broken || !setup?.mapping || !setup.startsOn || !(await this.d.writable(orgId))) return;
    const wanted = await this.wanted(orgId, setup);
    const links = new Map((await this.d.links.forRealm(orgId, setup.realmId)).map((l) => [`${l.kind}:${l.localId}`, l]));
    let sent = 0;
    for (const e of wanted) {
      if (sent >= PER_RUN) return;
      let link = links.get(`${e.kind}:${e.localId}`);
      // At most two steps: a voided invoice whose first try went unanswered is found again, then voided.
      for (let turn = 0; turn < 2; turn++) {
        const step = nextStep(e, link, this.d.clock.now());
        if (!step) break;
        sent++;
        const next = await this.send(setup, e, step);
        if (next === "stop") return;
        if (!next) break;
        link = next;
      }
    }
  }

  private async wanted(orgId: string, setup: BooksSetup): Promise<Entry[]> {
    const [invoices, customers, drafts, bills, events, periods, plant, org] = await Promise.all([
      this.d.sales.invoices(orgId),
      this.d.sales.customers(orgId),
      this.d.drafts.forOrg(orgId),
      this.d.inputs.bills(orgId),
      this.d.ledger.forOrg(orgId),
      this.d.periods.forOrg(orgId),
      this.d.plant.forOrg(orgId),
      this.d.profile.forOrg(orgId),
    ]);
    if (!setup.mapping || !setup.startsOn) return [];
    const base = { startsOn: setup.startsOn, invoicePrefix: org?.invoicePrefix ?? "INV", invoices, customers, drafts, bills, events, periods, facilities: plant.facilities, mapping: setup.mapping, chart: setup.chart, now: this.d.clock.now() };
    const costs = new Map(await Promise.all(monthsFor(base).map(async (m) => [`${m.facilityId}:${m.month}`, await this.d.costs.forMonth(orgId, m.facilityId, m.month)] as const)));
    // Oldest first, so QuickBooks fills in the order things happened.
    return wantedEntries({ ...base, costs }).reverse();
  }

  /** One step for one entry. Returns the link after it, "stop" when QuickBooks can't be used right now, or null when someone else has the entry. */
  private async send(setup: BooksSetup, e: Entry, step: Exclude<Step, null>): Promise<Link | "stop" | null> {
    const key = { orgId: setup.orgId, realmId: setup.realmId, kind: e.kind, localId: e.localId };
    const now = this.d.clock.now();
    const claim = this.d.ids.next();
    await this.d.claims.claim(key, { claim, requestId: this.d.ids.next(), now, until: new Date(now.getTime() + SEND_CLAIM_MS) });
    const mine = await this.d.links.one(key);
    // Someone else has it, or finished it while we were getting here.
    if (!mine || mine.claim !== claim) return null;
    const settled = { qboId: mine.qboId, syncToken: mine.syncToken, fingerprint: mine.fingerprint, requestId: mine.requestId, attempts: mine.attempts, nextTryAt: mine.nextTryAt, failed: mine.failed, code: mine.code, detail: mine.detail, syncedAt: mine.syncedAt };
    if (nextStep(e, mine, now) !== step || !e.doc) {
      await this.d.claims.settle(key, claim, settled);
      return null;
    }
    const attempts = mine.attempts + 1;
    let parties: { kind: "customer" | "vendor" | "item"; localId: string }[] = [];
    try {
      let done: Sent;
      if (step === "void") {
        const p = await this.call(setup, (b) => this.d.entries.void(b, { id: mine.qboId as string, syncToken: mine.syncToken }, mine.requestId as string));
        done = { qboId: p.id, syncToken: p.syncToken, fingerprint: VOIDED };
      } else {
        const { refs, used } = await this.refs(setup, e.doc);
        parties = used;
        const doc = e.doc;
        const p = await this.call(setup, (b) =>
          step === "replace" && doc.type !== "invoice"
            ? this.d.entries.replace(b, { id: mine.qboId as string, syncToken: mine.syncToken }, doc, refs, mine.requestId as string)
            : this.d.entries.create(b, doc, refs, mine.requestId as string),
        );
        done = { qboId: p.id, syncToken: p.syncToken, fingerprint: fingerprint(doc) };
      }
      const ok = { ...done, requestId: null, attempts: 0, nextTryAt: null, failed: false, code: null, detail: null, syncedAt: this.d.clock.now() };
      await this.d.claims.settle(key, claim, ok);
      return { ...mine, ...ok, claim: null, claimUntil: null };
    } catch (err) {
      if (err instanceof BooksRefused) {
        // A definite no: nothing was made, so the next try is a new request.
        const partyGone = step === "create" && STALE_PARTY.has(err.code);
        if (partyGone) for (const p of parties) await this.d.notes.forget({ ...key, ...p });
        await this.d.claims.settle(key, claim, { ...settled, requestId: null, attempts, failed: true, nextTryAt: null, code: partyGone ? "2500" : err.code, detail: err.detail });
        return null;
      }
      // No clear answer. The same request id goes with the next try, so an entry QuickBooks did take isn't made twice.
      const over = attempts >= MAX_ATTEMPTS;
      const reconnect = err instanceof NeedsReconnect;
      await this.d.claims.settle(key, claim, { ...settled, ...(reconnect ? {} : { attempts, failed: over, code: over ? "gave-up" : null, detail: null, nextTryAt: over ? null : nextTry(attempts, this.d.clock.now()) }) });
      if (reconnect || err instanceof TryLater) return "stop";
      throw err;
    }
  }

  private call<T>(setup: BooksSetup, run: (b: Books) => Promise<T>): Promise<T> {
    return withAccess(this.d.access, { orgId: setup.orgId, provider: "quickbooks" }, (access) => run({ realmId: setup.realmId, access }));
  }

  /** The QuickBooks ids a document points at, found once and remembered. */
  private async refs(setup: BooksSetup, doc: Doc): Promise<{ refs: Refs; used: { kind: "customer" | "vendor" | "item"; localId: string }[] }> {
    if (doc.type === "journal") return { refs: { partyId: null, itemId: null, sendNumber: true }, used: [] };
    const used: { kind: "customer" | "vendor" | "item"; localId: string }[] = [];
    const known = async (kind: "customer" | "vendor" | "item", localId: string, find: (b: Books) => Promise<string>) => {
      used.push({ kind, localId });
      const key = { orgId: setup.orgId, realmId: setup.realmId, kind, localId };
      const hit = (await this.d.links.one(key))?.qboId;
      if (hit) return hit;
      const id = await this.call(setup, find);
      await this.d.notes.remember(key, id, this.d.clock.now());
      return id;
    };
    if (doc.type === "bill") return { refs: { partyId: await known("vendor", doc.vendor.localId, (b) => this.d.parties.vendor(b, doc.vendor)), itemId: null, sendNumber: true }, used };
    const partyId = await known("customer", doc.customer.localId, (b) => this.d.parties.customer(b, doc.customer));
    const itemId = await known("item", doc.incomeAccountId, (b) => this.d.parties.salesItem(b, doc.incomeAccountId));
    return { refs: { partyId, itemId, sendNumber: setup.customNumbers }, used };
  }
}
