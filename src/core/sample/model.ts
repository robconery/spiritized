/**
 * The sample distillery a new user explores before setting up their own (spec F2).
 * Seven months of made-up but consistent activity: opening barrels, mashes, still runs,
 * fills, regauges, dumps, bottling, distributor invoices and tasting-room sales. The six
 * months before last are filed; last month waits on four agent drafts.
 */
import type { PosSale, SupplierBill } from "../agents/model";
import type { Period } from "../close/model";
import { type CostRate, OPENING, PROCESS, barrelKey, materialKey, packKey } from "../costs/model";
import { type Order, type PriceList, freeUnits, lotsOf, priceFor, reserve } from "../orders/model";
import { adjustmentEvent, bottleEvents, dumpEvents, fillEvents, gaugeEvent, mashEvent, openingEvent, readingEvent, removalEvent, stillRunEvents, toProcessingEvent } from "../floor/model";
import { type LedgerEvent, type NewEvent, barrelStates, holderContents, monthOf, monthStart, nextMonth, prevMonth, proofGallons, round2 } from "../ledger/model";
import type { Barrel, Batch, Facility, Sku, Vessel } from "../plant/model";
import type { Customer, Invoice } from "../sales/model";
import type { Membership, Org } from "../tenancy/model";

export type SampleCompany = {
  org: Org;
  facilities: Facility[];
  owner: Membership;
  vessels: Vessel[];
  barrels: Barrel[];
  batches: Batch[];
  skus: Sku[];
  events: LedgerEvent[];
  pos: PosSale[];
  bills: SupplierBill[];
  customers: Customer[];
  invoices: Invoice[];
  orders: Order[];
  priceLists: PriceList[];
  rates: CostRate[];
  periods: Period[];
};

/** A small seeded random generator, so the sample is the same every time. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleCompany(i: { ids: () => string; now: Date; userId: string; userName: string }): SampleCompany {
  const r = rng(20261117);
  const id = (p: string) => `${p}_${i.ids()}`;
  const orgId = id("o");
  const dsp = id("f");
  const room = id("f");
  const created = i.now;
  const lastMonth = prevMonth(monthOf(i.now));
  const firstMonth = prevMonth(prevMonth(prevMonth(prevMonth(prevMonth(prevMonth(lastMonth))))));
  const at = (month: string, day: number, hour = 9) => {
    const d = monthStart(month);
    d.setUTCDate(day);
    d.setUTCHours(hour + 10, Math.floor(r() * 50)); // Hawaii is UTC-10.
    return d;
  };

  const v = (name: string, kind: Vessel["kind"], capacityGal: number): Vessel => ({ id: id("v"), orgId, facilityId: dsp, name, kind, capacityGal });
  const fv = [v("FV-1", "fermenter", 600), v("FV-2", "fermenter", 600), v("FV-3", "fermenter", 600), v("FV-4", "fermenter", 600)];
  const pot = v("Pot still", "still", 300);
  const whiskeyRx = v("Whiskey receiver", "receiver", 250);
  const rumRx = v("Rum receiver", "receiver", 250);
  const feints = v("Feints tank", "feints", 150);
  const pt1 = v("Proofing tank 1", "proofing", 400);
  const pt2 = v("Proofing tank 2", "proofing", 400);
  const vessels = [...fv, pot, whiskeyRx, rumRx, feints, pt1, pt2];

  const coops = ["Ozark Cooperage", "Kelvin Cooperage", "Independent Stave"];
  const barrels: Barrel[] = Array.from({ length: 40 }, (_, n) => ({
    id: id("b"),
    orgId,
    facilityId: dsp,
    number: `SD-${String(301 + n).padStart(4, "0")}`,
    cooperage: coops[n % 3],
    sizeGal: n % 10 === 9 ? 30 : 53,
    charLevel: n % 4 === 0 ? "#3" : "#4",
    rack: `Rack ${String.fromCharCode(65 + Math.floor(n / 10))}-${(n % 10) + 1}`,
  }));

  const sku = (code: string, name: string, sizeMl: number, proof: number, price: number): Sku => ({ id: id("s"), orgId, code, name, sizeMl, proof, priceCents: price, casePack: 6 });
  const select = sku("BSW-750", "Barrel Select Whiskey", 750, 92, 2400);
  const rum = sku("SLR-750", "Silver Rum", 750, 80, 1600);
  const cask = sku("CSW-375", "Cask Strength Whiskey", 375, 118, 2000);
  const skus = [select, rum, cask];

  const events: LedgerEvent[] = [];
  const batches: Batch[] = [];
  const post = (list: NewEvent[] | NewEvent, by = "Grant", actor: LedgerEvent["actor"] = "person") => {
    for (const e of Array.isArray(list) ? list : [list]) events.push({ ...e, orgId, recordedAt: e.happenedAt, recordedBy: by, actor, draftId: e.draftId ?? null });
  };
  const contents = () => holderContents(events);
  const states = (now: Date) => barrelStates(barrels, events, now);

  // Opening balances on the first day of the sample: 22 barrels aging, some white rum in a tank.
  const open = at(firstMonth, 1, 0);
  barrels.slice(0, 22).forEach((b, n) => {
    const filled = new Date(open);
    filled.setUTCMonth(filled.getUTCMonth() - (4 + n * 1.3));
    if (n < 2) {
      // Two barrels turn two in the current month.
      filled.setTime(at(monthOf(i.now), 3).getTime());
      filled.setUTCFullYear(filled.getUTCFullYear() - 2);
    }
    const wg = b.sizeGal === 30 ? 29 : 51 - (n % 5) * 0.8;
    post(openingEvent({ id: i.ids(), facilityId: dsp, at: open, account: "storage", holderId: b.id, wineGallons: wg, proof: 118 + (n % 7), data: { spirit: n % 6 === 5 ? "Rye whiskey" : "Bourbon whiskey", filledAt: filled.toISOString() } }), "Opening balance", "import");
  });
  post(openingEvent({ id: i.ids(), facilityId: dsp, at: open, account: "processing", holderId: pt2.id, wineGallons: 60, proof: 80, data: { spirit: "Silver rum" } }), "Opening balance", "import");

  const customers: Customer[] = [
    { id: id("c"), orgId, name: "Makai Spirits Distribution", kind: "distributor", email: "orders@makai-spirits.example", phone: null, address: "Sand Island Access Rd, Honolulu", terms: 30, priceListId: null, createdAt: created },
    { id: id("c"), orgId, name: "Pōhaku Bar & Grill", kind: "restaurant", email: "manager@pohaku.example", phone: null, address: "Kuhio Hwy, Kapaʻa", terms: 15, priceListId: null, createdAt: created },
    { id: id("c"), orgId, name: "North Shore Market", kind: "retailer", email: "buyer@northshoremarket.example", phone: null, address: "Kuhio Hwy, Hanalei", terms: 30, priceListId: null, createdAt: created },
  ];
  const distributorList: PriceList = { id: id("pl"), orgId, name: "Distributors", prices: { [select.id]: 2200, [rum.id]: 1450 } };
  customers[0].priceListId = distributorList.id;
  const invoices: Invoice[] = [];
  const pos: PosSale[] = [];
  let invoiceNo = 1040;

  let barrelCursor = 22;
  let batchSeq = 1;
  const months: string[] = [];
  for (let m = firstMonth; m <= lastMonth; m = nextMonth(m)) months.push(m);

  for (const m of months) {
    const isLast = m === lastMonth;
    // Two whiskey mashes and one rum wash a month, each distilled the week after.
    for (const [k, spirit] of [["w1", "Bourbon whiskey"], ["w2", "Bourbon whiskey"], ["r1", "Silver rum"]] as const) {
      const day = k === "w1" ? 2 : k === "w2" ? 12 : 7;
      const vessel = fv[(batchSeq - 1) % 4];
      const batchId = id("m");
      const yy = monthStart(m).getUTCFullYear() % 100;
      batches.push({ id: batchId, orgId, facilityId: dsp, code: `${yy}-${String(batchSeq).padStart(3, "0")}`, spirit, recipe: spirit.includes("rum") ? "Molasses wash, 1 batch" : "70% corn, 20% rye, 10% malted barley", vesselId: vessel.id, gallons: 520, startedAt: at(m, day), createdBy: "Grant" });
      batchSeq++;
      post(mashEvent({ id: i.ids(), facilityId: dsp, at: at(m, day), batchId, vesselId: vessel.id, gallons: 520, gravity: 1.072, recipe: null, spirit, materials: spirit.includes("rum") ? { molasses: 95 } : { corn: 840, rye: 240, malt: 120 } }));
      post(readingEvent({ id: i.ids(), facilityId: dsp, at: at(m, day + 2), vesselId: vessel.id, batchId, gravity: 1.03, tempF: 84, abv: null, ph: 4.6, note: null }));
      post(readingEvent({ id: i.ids(), facilityId: dsp, at: at(m, day + 5), vesselId: vessel.id, batchId, gravity: 1.002, tempF: 80, abv: 9.1, ph: 4.1, note: null }));
      const rx = spirit.includes("rum") ? rumRx : whiskeyRx;
      const hearts = 58 + Math.round(r() * 8);
      post(
        stillRunEvents({
          ids: i.ids,
          facilityId: dsp,
          at: at(m, day + 6, 13),
          batchId,
          stillId: pot.id,
          spirit,
          cuts: [
            { cut: "heads", wineGallons: 4.5, proof: 166, receiverId: feints.id },
            { cut: "hearts", wineGallons: hearts, proof: spirit.includes("rum") ? 150 : 138 + Math.round(r() * 6), receiverId: rx.id },
            { cut: "tails", wineGallons: 9, proof: 92, receiverId: feints.id },
          ],
        }),
      );
    }
    // Fill barrels from the whiskey receiver, keeping it from going negative.
    const fillDays = [10, 21];
    for (const day of fillDays) {
      const rx = contents().get(whiskeyRx.id);
      const empties = states(at(m, day)).filter((b) => b.status === "empty" && b.sizeGal === 53);
      const wanted = 2;
      const wg = 53 * 125 / 125; // 53 wine gallons at 125 proof per barrel
      const pgEach = proofGallons(52, 125);
      const can = Math.min(wanted, Math.floor(((rx?.proofGallons ?? 0) - 1) / pgEach), empties.length);
      if (can > 0) {
        post(fillEvents({ ids: i.ids, facilityId: dsp, at: at(m, day, 14), barrels: empties.slice(0, can), fromVesselId: whiskeyRx.id, wineGallonsEach: 52, proof: 125, spirit: "Bourbon whiskey" }));
        barrelCursor += can;
      }
      void wg;
    }
    // The receiver is set down to entry proof with water; what's left over after fills goes to the feints at month end.
    // Rum goes straight to processing.
    const rumNow = contents().get(rumRx.id);
    if (rumNow && rumNow.wineGallons > 1) {
      post(toProcessingEvent({ id: i.ids(), facilityId: dsp, at: at(m, 24, 10), fromVesselId: rumRx.id, intoVesselId: pt2.id, wineGallons: rumNow.wineGallons, proof: round2((rumNow.proofGallons / rumNow.wineGallons) * 100) }));
    }
    // Regauges: three barrels a month. Last month's first one shows a big loss, waiting for the Warehouse agent.
    const aging = states(at(m, 18)).filter((b) => b.status === "aging").sort((a, b) => b.ageDays - a.ageDays);
    aging.slice(3, 6).forEach((b, n) => {
      const big = isLast && n === 0;
      const share = big ? 0.09 : 0.025 + r() * 0.02;
      const newPg = round2(b.proofGallons * (1 - share));
      const proof = round2(b.proof - 0.4);
      const wg = round2((newPg / proof) * 100);
      const g = gaugeEvent({ id: i.ids(), facilityId: dsp, at: at(m, 18 + n, 11), barrel: b, wineGallons: wg, proof });
      post(g);
      if (!(isLast && n < 2)) {
        const adj = adjustmentEvent({ id: i.ids(), facilityId: dsp, at: g.happenedAt, account: "storage", holderId: b.id, wineGallons: wg - b.wineGallons, proofGallons: g.proofGallons - b.proofGallons, note: `Regauge of barrel ${b.number}`, data: { gaugeId: g.id } });
        if (adj) post(adj, "Vindi");
      }
    });
    // Dump the two oldest barrels into proofing tank 1 and bottle from it.
    for (const b of states(at(m, 15)).filter((x) => x.status === "aging" && !x.pendingGauge).sort((a, c) => c.ageDays - a.ageDays).slice(0, 2)) {
      post(dumpEvents({ ids: i.ids, facilityId: dsp, at: at(m, 15, 10), barrel: b, intoVesselId: pt1.id, gauge: null }));
    }
    // Bottling: whiskey from PT-1, rum from PT-2.
    const bottle = (tank: Vessel, s: Sku, share: number, day: number) => {
      const c = contents().get(tank.id);
      if (!c || c.proofGallons < 5) return 0;
      const bottlePg = (s.sizeMl / 3785.411784) * (s.proof / 100);
      const units = Math.floor((c.proofGallons * share) / bottlePg / 6) * 6;
      if (units <= 0) return 0;
      post(bottleEvents({ ids: i.ids, facilityId: dsp, at: at(m, day, 9), fromVesselId: tank.id, sku: s, units, tank: c, lossProofGallons: round2(c.proofGallons * 0.004) }));
      return units;
    };
    bottle(pt1, select, 0.8, 22);
    bottle(pt1, cask, 0.9, 23);
    bottle(pt2, rum, 0.85, 26);

    // Distributor invoice and restaurant invoice, posting taxpaid removals.
    const onHand = (s: Sku) => {
      let n = 0;
      for (const e of events) if (e.skuId === s.id) n += e.type === "bottled" ? e.units : e.type === "removed_taxpaid" ? -e.units : 0;
      return n;
    };
    const invoice = (c: Customer, day: number, lines: [Sku, number][], status: Invoice["status"]) => {
      const issuedOn = at(m, day).toISOString().slice(0, 10);
      const real = lines.map(([s, q]) => [s, Math.min(q, onHand(s))] as const).filter(([, q]) => q > 0);
      if (!real.length) return;
      const inv: Invoice = {
        id: id("i"),
        orgId,
        facilityId: dsp,
        number: ++invoiceNo,
        customerId: c.id,
        issuedOn,
        dueOn: new Date(new Date(`${issuedOn}T12:00:00Z`).getTime() + c.terms * 86_400_000).toISOString().slice(0, 10),
        status,
        lines: real.map(([s, q]) => ({ skuId: s.id, description: `${s.name} ${s.sizeMl} mL`, qty: q, unitCents: c.kind === "distributor" ? s.priceCents : Math.round(s.priceCents * 1.25) })),
        notes: c.kind === "distributor" ? "Picked up at the distillery." : null,
        removeTaxpaid: true,
        createdBy: "Vindi",
        createdAt: at(m, day),
        paidOn: status === "paid" ? at(m, Math.min(day + 12, 28)).toISOString().slice(0, 10) : null,
      };
      invoices.push(inv);
      post(real.map(([s, q]) => removalEvent({ id: i.ids(), facilityId: dsp, at: at(m, day, 15), sku: s, units: q, channel: "invoice", note: `Invoice ${inv.number}`, data: { invoiceId: inv.id } })), "Vindi");
    };
    invoice(customers[0], 27, [[select, 120], [rum, 96], [cask, 24]], isLast ? "issued" : "paid");
    invoice(customers[1], 28, [[select, 12], [rum, 12]], isLast ? "issued" : "paid");

    // Tasting room: point-of-sale sales and matching removals. Last month, 2 bottles of Barrel Select are missing a removal.
    const sold: [Sku, number, number][] = [[select, isLast ? 14 : 10 + Math.floor(r() * 6), isLast ? 12 : -1], [rum, 9, -1], [cask, 3, -1]];
    for (const [s, units, removed] of sold) {
      const day = 20 + Math.floor(r() * 7);
      const soldOn = at(m, day).toISOString().slice(0, 10);
      pos.push({ id: i.ids(), orgId, facilityId: dsp, soldOn, skuId: s.id, units, channel: "tasting room", importedAt: at(m, 28) });
      const take = Math.min(removed < 0 ? units : removed, onHand(s));
      if (take > 0) post(removalEvent({ id: i.ids(), facilityId: dsp, at: at(m, day, 16), sku: s, units: take, channel: "tasting room", note: "Moved to the tasting room" }), "Vindi");
    }
    // Materials received each month (barley price rises last month; that bill waits for Capture).
    if (!isLast) {
      post(
        {
          id: i.ids(),
          facilityId: dsp,
          type: "received",
          happenedAt: at(m, 5),
          fromAccount: null,
          toAccount: null,
          fromHolder: null,
          toHolder: null,
          wineGallons: 0,
          proof: 0,
          proofGallons: 0,
          batchId: null,
          skuId: null,
          units: 0,
          note: "Leeward Grain Supply",
          data: { supplier: "Leeward Grain Supply", lines: [{ item: "Malted barley", qty: 20, unit: "bag", unitCents: 3450, account: "Raw materials" }, { item: "Yellow corn", qty: 60, unit: "bag", unitCents: 2100, account: "Raw materials" }] },
          reverses: null,
        },
        "Vindi",
      );
    }
  }

  // This month so far: two mashes fermenting, one with readings, so the floor has live work.
  const thisMonth = monthOf(i.now);
  const today = i.now.getUTCDate();
  [
    { vessel: fv[0], day: Math.max(1, today - 4), spirit: "Bourbon whiskey" },
    { vessel: fv[2], day: Math.max(1, today - 1), spirit: "Silver rum" },
  ].forEach((b) => {
    const batchId = id("m");
    batches.push({ id: batchId, orgId, facilityId: dsp, code: `${monthStart(thisMonth).getUTCFullYear() % 100}-${String(batchSeq++).padStart(3, "0")}`, spirit: b.spirit, recipe: b.spirit.includes("rum") ? "Molasses wash" : "70% corn, 20% rye, 10% malted barley", vesselId: b.vessel.id, gallons: 520, startedAt: at(thisMonth, b.day), createdBy: "Grant" });
    post(mashEvent({ id: i.ids(), facilityId: dsp, at: at(thisMonth, b.day, 0), batchId, vesselId: b.vessel.id, gallons: 520, gravity: 1.07, recipe: null, spirit: b.spirit, materials: b.spirit.includes("rum") ? { molasses: 95 } : { corn: 840, rye: 240, malt: 120 } }));
    if (b.day < today - 1) post(readingEvent({ id: i.ids(), facilityId: dsp, at: at(thisMonth, b.day + 2, 0), vesselId: b.vessel.id, batchId, gravity: 1.024, tempF: 83, abv: null, ph: 4.4, note: "Krausen dropping" }));
  });
  void barrelCursor;

  const bills: SupplierBill[] = [
    {
      id: i.ids(),
      orgId,
      facilityId: dsp,
      supplier: "Leeward Grain Supply",
      reference: "LGS-20418",
      billedOn: at(lastMonth, 6).toISOString().slice(0, 10),
      lines: [
        { item: "Malted barley", qty: 20, unit: "bag", unitCents: 3895, account: "Raw materials" },
        { item: "Yellow corn", qty: 60, unit: "bag", unitCents: 2100, account: "Raw materials" },
        { item: "Inter-island freight", qty: 1, unit: "shipment", unitCents: 18500 },
      ],
      createdBy: "Vindi",
      createdAt: at(lastMonth, 6),
    },
  ];

  const periods: Period[] = months.slice(0, -1).map((m) => ({
    id: id("p"),
    orgId,
    facilityId: dsp,
    month: m,
    status: "filed",
    readyAt: at(nextMonth(m), 6),
    closedAt: at(nextMonth(m), 8),
    closedBy: "Vindi",
    packet: null,
    filedAt: at(nextMonth(m), 10),
    confirmation: `PG${String(4400000 + Math.floor(r() * 99999))}`,
  }));

  // A draft invoice this month for the back office to finish.
  invoices.push({
    id: id("i"),
    orgId,
    facilityId: dsp,
    number: ++invoiceNo,
    customerId: customers[2].id,
    issuedOn: i.now.toISOString().slice(0, 10),
    dueOn: new Date(i.now.getTime() + 30 * 86_400_000).toISOString().slice(0, 10),
    status: "draft",
    lines: [
      { skuId: select.id, description: "Barrel Select Whiskey 750 mL", qty: 24, unitCents: 3000 },
      { skuId: null, description: "Delivery to Hanalei", qty: 1, unitCents: 3500 },
    ],
    notes: null,
    removeTaxpaid: true,
    createdBy: "Vindi",
    createdAt: i.now,
    paidOn: null,
  });

  // One order waiting to be picked up, and what things cost, so cost per bottle works from the start.
  const wanted = [{ sku: select, units: 24 }, { sku: rum, units: 36 }].map((w) => ({ ...w, units: Math.min(w.units, freeUnits(lotsOf(events, skus, []), dsp, w.sku.id)) })).filter((w) => w.units > 0);
  const lots = lotsOf(events, skus, []);
  const orders: Order[] = wanted.length
    ? [{ id: id("o"), orgId, facilityId: dsp, number: 101, customerId: customers[0].id, orderedOn: i.now.toISOString().slice(0, 10), wantedOn: new Date(i.now.getTime() + 5 * 86_400_000).toISOString().slice(0, 10), status: "open", lines: wanted.map((w) => ({ skuId: w.sku.id, units: w.units, unitCents: priceFor(w.sku, distributorList), lots: reserve(lots, { facilityId: dsp, sku: w.sku, units: w.units }) })), notes: null, createdBy: "Vindi", createdAt: i.now, deliveredOn: null, invoiceId: null }]
    : [];
  const rates: CostRate[] = [
    [materialKey("corn"), 0.42], [materialKey("rye"), 0.58], [materialKey("malt"), 0.69], [materialKey("molasses"), 3.1],
    [barrelKey("new"), 285], [barrelKey("used"), 95], [PROCESS, 6.5], [OPENING, 18], [packKey(select.id), 3.4], [packKey(rum.id), 2.6], [packKey(cask.id), 3.1],
  ].map(([key, dollars]) => ({ key: String(key), dollars: Number(dollars), from: firstMonth }));

  return {
    org: { id: orgId, name: "Sample Distilling Co.", sample: true, comped: false, ownerId: i.userId, invoicePrefix: "SDC", address: "Kaumualiʻi Hwy, Kauaʻi, Hawaii", createdAt: created },
    facilities: [
      { id: dsp, orgId, name: "Kauaʻi distillery", kind: "dsp", registry: "DSP-HI-00001", location: "Kauaʻi" },
      { id: room, orgId, name: "Tasting room", kind: "tasting_room", registry: null, location: "Kauaʻi" },
    ],
    owner: { orgId, userId: i.userId, role: "owner", createdAt: created },
    vessels,
    barrels,
    batches,
    skus,
    events: events.sort((a, b) => a.happenedAt.getTime() - b.happenedAt.getTime()),
    pos,
    bills,
    customers,
    invoices,
    orders,
    priceLists: [distributorList],
    rates,
    periods,
  };
}
