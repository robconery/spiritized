import type { RunAgents } from "../agents/commands";
import type { PeriodReader } from "../close/queries";
import type { OpenAccess } from "../connections/commands";
import { ConnectionRefused, withAccess } from "../connections/model";
import type { ConnectionWriter } from "../connections/ports";
import type { ConnectionLookup } from "../connections/queries";
import type { Actor, RecordEntry } from "../floor/commands";
import { removalEvent } from "../floor/model";
import { InvalidEntry, caseGoods, casesHolder } from "../ledger/model";
import type { LedgerReader } from "../ledger/queries";
import type { PlantReader } from "../plant/queries";
import type { Clock, IdGen } from "../shared/ports";
import { must } from "../tenancy/model";
import { MAX_LOCATIONS, type SaleMode, type SquareLocation, type Target, checkTarget } from "./model/mapping";
import { PULL_PAGES, type SquareOrder, bookOrder, businessDate, openedBottles, pullFrom, readEvent, rebook, rowsOf } from "./model/sales";
import { TASTING_ROOM, countDifference, shelfData, shelfLine, movedIn } from "./model/shelf";
import type { OrderBook, ShelfWriter, SquareCatalog, SquareSales, SquareSetupWriter } from "./ports";
import type { BookedOrders, ShelfReader, SquareSetup, SquareSetupReader } from "./queries";

/** Reads the locations and items of the connected Square account. Matches already made stay as they are. */
export class ReadSquareCatalog {
  constructor(private readonly d: { access: OpenAccess; connections: ConnectionLookup; catalog: SquareCatalog; setups: SquareSetupReader; writer: SquareSetupWriter; clock: Clock }) {}
  /** `by` is the person who asked, or null when Proofline reads it by itself. */
  async execute(input: { orgId: string; by: Actor | null }): Promise<void> {
    if (input.by) must(input.by, "setup");
    const [found, items] = await withAccess(this.d.access, { orgId: input.orgId, provider: "square" }, (access) => Promise.all([this.d.catalog.locations(access), this.d.catalog.items(access)]));
    const c = await this.d.connections.forOrg(input.orgId, "square");
    if (!c) return;
    const before = await this.d.setups.setup(input.orgId, c.externalId);
    const locations = found.map((l) => ({ ...l, facilityId: before?.locations.find((b) => b.id === l.id)?.facilityId ?? null }));
    await this.d.writer.readCatalog({ orgId: input.orgId, merchantId: c.externalId, locations, items, at: this.d.clock.now() });
  }
}

/** Puts Square orders on the books. The same order twice, or an older version after a newer one, changes nothing. */
export class BookOrders {
  constructor(private readonly d: { booked: BookedOrders; book: OrderBook; shelf: ShelfWriter; shelfReader: ShelfReader; setups: SquareSetupReader; plant: PlantReader; periods: PeriodReader; agents: Pick<RunAgents, "execute">; ids: IdGen; clock: Clock }) {}

  async execute(input: { setup: SquareSetup; orders: SquareOrder[] | "waiting" }): Promise<void> {
    const { setup } = input;
    const { orgId } = setup;
    if (!setup.mode || !setup.startsOn) return;
    const [items, plant, periods] = await Promise.all([this.d.setups.items(orgId, setup.merchantId), this.d.plant.forOrg(orgId), this.d.periods.forOrg(orgId)]);
    const targets = new Map(items.flatMap((i) => (i.target ? [[i.variationId, i.target] as const] : [])));
    const now = this.d.clock.now();

    const next = [];
    if (input.orders === "waiting") {
      for (const o of await this.d.booked.waiting(orgId, 200)) {
        const again = rebook(o, targets);
        if (again.waiting < o.waiting) next.push(again);
      }
    } else {
      const before = new Map((await this.d.booked.byId(orgId, input.orders.map((o) => o.id))).map((o) => [o.orderId, o]));
      for (const order of input.orders) {
        const old = before.get(order.id) ?? null;
        if (old && (old.version > order.version || (old.version === order.version && !old.waiting))) continue;
        if (!old && order.state !== "COMPLETED") continue;
        const location = setup.locations.find((l) => l.id === order.locationId);
        const facilityId = old?.facilityId ?? location?.facilityId;
        if (!location || !facilityId) continue;
        const booked = bookOrder({ orgId, order, before: old, location: { ...location, facilityId }, mode: setup.mode, targets, periods, now });
        if (booked.soldOn < setup.startsOn) continue;
        next.push(booked);
      }
    }

    const poured = new Set<string>();
    let sold = false;
    for (const order of next) {
      const rows = rowsOf(order, plant.skus);
      await this.d.book.book({ order, claim: this.d.ids.next(), ...rows });
      for (const r of rows.shelf) if (r.kind === "bond_pour") poured.add(`${r.facilityId} ${r.skuId}`);
      sold ||= order.mode === "bond";
    }
    for (const k of poured) {
      const [facilityId, skuId] = k.split(" ");
      const sku = plant.skus.find((s) => s.id === skuId);
      if (sku) await this.d.shelf.add(openedBottles({ orgId, facilityId, sku, pours: await this.d.shelfReader.bondPours(orgId, facilityId, skuId), now }));
    }
    // The Reconciler looks again, so a missing removal is drafted for someone to approve.
    if (sold) await this.d.agents.execute({ orgId });
  }
}

/** Catches up with Square: every finished order changed since the last look, whether or not its notice arrived. */
export class PullSales {
  constructor(private readonly d: { access: OpenAccess; connections: ConnectionLookup; sales: SquareSales; setups: SquareSetupReader; writer: SquareSetupWriter; booker: BookOrders; catalog: ReadSquareCatalog; writable: (orgId: string) => Promise<boolean>; clock: Clock }) {}

  async execute(input: { orgId: string; by: Actor | null }): Promise<void> {
    if (input.by) must(input.by, "log");
    const c = await this.d.connections.forOrg(input.orgId, "square");
    const setup = c && (await this.d.setups.setup(input.orgId, c.externalId));
    if (!c || !setup?.startsOn || !setup.confirmedAt || !(await this.d.writable(input.orgId))) return;
    const locationIds = setup.locations.filter((l) => l.facilityId).map((l) => l.id);
    if (!locationIds.length) return;
    const now = this.d.clock.now();
    const { since, deep } = pullFrom({ startsOn: setup.startsOn, pulledTo: setup.pulledTo, deepPulledTo: setup.deepPulledTo }, now);
    const known = new Set((await this.d.setups.items(input.orgId, setup.merchantId)).map((i) => i.variationId));
    let read = false;
    let cursor: string | null = null;
    let to = now;
    for (let page = 0; page < PULL_PAGES; page++) {
      const at: string | null = cursor;
      const res: { orders: SquareOrder[]; cursor: string | null } = await withAccess(this.d.access, { orgId: input.orgId, provider: "square" }, (access) => this.d.sales.changed(access, { locationIds, since, cursor: at }));
      if (!read && res.orders.some((o) => o.lines.some((l) => l.variationId && !known.has(l.variationId)))) {
        // Something new is on sale. Read the items so the owner can see it and match it.
        await this.d.catalog.execute({ orgId: input.orgId, by: null });
        read = true;
      }
      await this.d.booker.execute({ setup, orders: res.orders });
      cursor = res.cursor;
      if (!cursor) break;
      to = res.orders.at(-1)?.changedAt ?? to;
    }
    // Stopped part way: the next pull carries on from the last order read.
    await this.d.writer.pulled({ orgId: input.orgId, merchantId: setup.merchantId, to: cursor ? to : now, deep: deep && !cursor });
  }
}

/** Acts on a notice whose signature was checked. The notice only says which order to look at; the order is read from Square. */
export class TakeSquareEvent {
  constructor(private readonly d: { env: string; access: OpenAccess; connections: ConnectionLookup; connectionWriter: ConnectionWriter; sales: SquareSales; setups: SquareSetupReader; booker: BookOrders; pull: PullSales; writable: (orgId: string) => Promise<boolean> }) {}

  async execute(input: { body: string }): Promise<void> {
    const e = readEvent(input.body);
    if (!e) return;
    const orgId = await this.d.connections.holderOf("square", this.d.env, e.merchantId);
    const c = orgId && (await this.d.connections.forOrg(orgId, "square"));
    if (!orgId || !c) return;
    if (e.type === "oauth.authorization.revoked") {
      // A late notice about an earlier connection must not break the one made since.
      if (e.revokedAt && e.revokedAt > c.connectedAt) await this.d.connectionWriter.markBroken(orgId, "square", "Someone disconnected Proofline in Square. Connect it again to keep counting sales.");
      return;
    }
    if (c.broken || !(await this.d.writable(orgId))) return;
    const setup = await this.d.setups.setup(orgId, c.externalId);
    if (!setup?.confirmedAt) return;
    if (e.orderId) {
      const id = e.orderId;
      const order = await withAccess(this.d.access, { orgId, provider: "square" }, (access) => this.d.sales.order(access, id));
      if (order) await this.d.booker.execute({ setup, orders: [order] });
    }
    // A refund's bottles are on a new order of their own, which the notice may not name.
    if (e.type.startsWith("refund.")) await this.d.pull.execute({ orgId, by: null });
  }
}

/** The owner confirms the matches, the locations and where sales come from. Sales waiting for a match are counted now. */
export class ConfirmSquare {
  constructor(private readonly d: { connections: ConnectionLookup; setups: SquareSetupReader; writer: SquareSetupWriter; plant: PlantReader; booker: BookOrders; clock: Clock }) {}

  async execute(input: { who: Actor; mode: SaleMode; startsOn: string; locations: Record<string, string | null>; targets: Record<string, Target | null> }): Promise<void> {
    must(input.who, "setup");
    const { orgId } = input.who;
    const c = await this.d.connections.forOrg(orgId, "square");
    const setup = c && (await this.d.setups.setup(orgId, c.externalId));
    if (!setup) throw new ConnectionRefused("Connect Square first.");
    if (input.mode !== "shelf" && input.mode !== "bond") throw new InvalidEntry("Say where the tasting room's bottles come from.");
    const now = this.d.clock.now();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn) || Number.isNaN(Date.parse(input.startsOn))) throw new InvalidEntry("Pick the first day to count sales from.");
    if (input.startsOn > new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10)) throw new InvalidEntry("The first day to count can't be in the future.");
    const [plant, items] = await Promise.all([this.d.plant.forOrg(orgId), this.d.setups.items(orgId, setup.merchantId)]);
    const locations: SquareLocation[] = setup.locations.map((l) => {
      const facilityId = (l.id in input.locations ? input.locations[l.id] : l.facilityId) || null;
      const f = plant.facilities.find((x) => x.id === facilityId);
      if (facilityId && !f) throw new InvalidEntry(`Pick one of your facilities for ${l.name}.`);
      if (f && input.mode === "bond" && f.kind !== "dsp") throw new InvalidEntry(`Bottles sold straight from bond leave a distillery. Pick the distillery for ${l.name}.`);
      return { ...l, facilityId };
    });
    const used = locations.filter((l) => l.facilityId).length;
    if (!used) throw new InvalidEntry("Pick at least one Square location to count sales from.");
    if (used > MAX_LOCATIONS) throw new InvalidEntry(`Pick up to ${MAX_LOCATIONS} Square locations.`);
    const targets = items.flatMap((i) => {
      const t = input.targets[i.variationId];
      return t ? [{ variationId: i.variationId, target: checkTarget(t, plant.skus, i.name) }] : [];
    });
    await this.d.writer.confirm({ orgId, merchantId: setup.merchantId, locations, mode: input.mode, startsOn: input.startsOn, targets, by: input.who.name, at: now });
    const after = await this.d.setups.setup(orgId, setup.merchantId);
    if (after) await this.d.booker.execute({ setup: after, orders: "waiting" });
  }
}

/** Moves bottles from bond to a tasting room (P-102). This is the taxpaid removal, and it puts them on the shelf. */
export class MoveToShelf {
  constructor(private readonly d: { record: RecordEntry; plant: PlantReader; ledger: LedgerReader }) {}
  /** `id` comes from the form, so pressing the button twice posts one move. */
  async execute(input: { who: Actor; id: string; fromFacilityId: string; toFacilityId: string; skuId: string; units: number; at: Date; note: string | null }): Promise<void> {
    must(input.who, "log");
    const [plant, events] = await Promise.all([this.d.plant.forOrg(input.who.orgId), this.d.ledger.forOrg(input.who.orgId)]);
    if (events.some((e) => e.id === input.id)) return;
    const from = plant.facilities.find((f) => f.id === input.fromFacilityId && f.kind !== "tasting_room");
    const to = plant.facilities.find((f) => f.id === input.toFacilityId);
    const sku = plant.skus.find((s) => s.id === input.skuId);
    if (!from) throw new InvalidEntry("Pick the distillery the bottles leave.");
    if (!to) throw new InvalidEntry("Pick the tasting room they go to.");
    if (!sku) throw new InvalidEntry("Pick a product.");
    const inBond = caseGoods(events).get(casesHolder(from.id, sku.id)) ?? 0;
    if (Number.isInteger(input.units) && input.units > inBond) throw new InvalidEntry(`${from.name} has ${Math.max(0, inBond)} bottles of ${sku.name} in bond. Log the bottling run first if that's wrong.`);
    const event = removalEvent({ id: input.id, facilityId: from.id, at: input.at, sku, units: input.units, channel: TASTING_ROOM, note: input.note ?? `Moved to ${to.name}`, data: shelfData(plant.facilities, from.id, TASTING_ROOM, to.id) });
    await this.d.record.execute({ who: input.who, events: [event] });
  }
}

/** Sets the shelf to what someone counted. The difference is a row of its own; no tax changes. */
export class CountShelf {
  constructor(private readonly d: { shelf: ShelfReader; writer: ShelfWriter; ledger: LedgerReader; plant: PlantReader; ids: IdGen; clock: Clock }) {}
  async execute(input: { who: Actor; facilityId: string; skuId: string; bottles: number; openMl: number; note: string | null }): Promise<void> {
    must(input.who, "log");
    const { orgId } = input.who;
    const [plant, events, totals] = await Promise.all([this.d.plant.forOrg(orgId), this.d.ledger.forOrg(orgId), this.d.shelf.totals(orgId)]);
    const sku = plant.skus.find((s) => s.id === input.skuId);
    if (!sku) throw new InvalidEntry("Pick a product.");
    if (!plant.facilities.some((f) => f.id === input.facilityId)) throw new InvalidEntry("Pick one of your facilities.");
    const line = shelfLine(input.facilityId, sku, movedIn(events).get(`${input.facilityId}:${sku.id}`) ?? 0, totals.find((t) => t.facilityId === input.facilityId && t.skuId === sku.id) ?? { units: 0, ml: 0 });
    const diff = countDifference(line, input);
    if (!diff) return;
    const now = this.d.clock.now();
    await this.d.writer.add({ shelf: [{ orgId, id: `count:${this.d.ids.next()}`, facilityId: input.facilityId, skuId: sku.id, kind: "count", ...diff, happenedOn: businessDate(now, "Pacific/Honolulu"), orderId: null, note: input.note, recordedBy: input.who.name, createdAt: now }], pos: [] });
  }
}
