/**
 * The MCP tools (D-021). Each one calls the same core commands and queries the app's
 * screens use, as the person who owns the API key, so roles and closed months apply
 * exactly as they do in the browser. Agents still only draft; nothing here files or pays.
 */
import { z } from "zod";
import { describe, holderNames, workingMonth } from "@/core/agents/model";
import { closeBlockers, closedReports, statusOf } from "@/core/close/model";
import { bottleEvents, dumpEvents, fillEvents, gaugeEvent, happenedAt, historyOf, lossEvent, readingEvent, removalEvent, stillRunEvents, toProcessingEvent, vesselStatuses } from "@/core/floor/model";
import { withReadings } from "@/core/floor/model/entries";
import { bottleCost, costBook, invoiceSales, margins, monthlyCost, rateName } from "@/core/costs/model";
import { gauge } from "@/core/gauging/model";
import { lotsOf, orderNumber, orderTotal } from "@/core/orders/model";
import { ACCOUNT_LABELS, EVENT_TYPES, InvalidEntry, balances, barrelStates, caseGoods, casesHolder, dueDate, holderContents, label, monthOf, prevMonth, reversedIds, round2, type LedgerEvent } from "@/core/ledger/model";
import { FACILITY_KINDS, VESSEL_KINDS, type FacilityKind, type VesselKind } from "@/core/plant/model";
import { MAPPING, packetFields } from "@/core/reports/model";
import { CUSTOMER_KINDS, type CustomerKind, invoiceNumber, invoiceTotal, isOverdue } from "@/core/sales/model";
import { shelfData } from "@/core/square/model/shelf";
import { NotAllowed, ROLES, type Role, can } from "@/core/tenancy/model";
import { barrelIdFor, facilityFor, type McpContext, skuFor, vesselFor } from "./context";

type Tool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodObject;
  /** Changes nothing: safe for an assistant to call freely. */
  readOnly?: boolean;
  run: (c: McpContext, args: never) => Promise<unknown>;
};

const month = z.string().regex(/^\d{4}-\d{2}$/).describe("A month as YYYY-MM");
const facility = z.string().optional().describe("Facility id or name. Defaults to the distillery.");
const when = z.string().optional().describe("When it happened, ISO date or date-time. Defaults to now.");
const gallons = z.number().positive();
const tempF = z.number().min(1).max(100).optional().describe("Temperature when gauged, in °F. Give it with the uncorrected hydrometer proof and measured gallons, and both are corrected to 60°F with the TTB tables. Leave it out when the numbers are already corrected.");

const tool = <S extends z.ZodObject>(t: { name: string; title: string; description: string; input: S; readOnly?: boolean; run: (c: McpContext, a: z.infer<S>) => Promise<unknown> }): Tool => t as unknown as Tool;

async function events(c: McpContext) {
  return c.app.ledgerReader.forOrg(c.org.id);
}

async function inputs(c: McpContext) {
  const [ev, pos, bills, drafts, periods] = await Promise.all([events(c), c.app.inputsReader.posSales(c.org.id), c.app.inputsReader.bills(c.org.id), c.app.draftReader.forOrg(c.org.id), c.app.periodReader.forOrg(c.org.id)]);
  return { events: ev, plant: c.plant, pos, bills, drafts, periods, now: c.now };
}

/** After a write the agents look again, as they do after a write in the app. */
async function after(c: McpContext) {
  await c.app.runAgents.execute({ orgId: c.org.id });
}

function entryView(e: LedgerEvent, names: Map<string, string>, undone: Set<string>) {
  return {
    id: e.id,
    at: e.happenedAt.toISOString(),
    entry: label(e.type),
    from: e.fromHolder ? names.get(e.fromHolder) : e.fromAccount ? ACCOUNT_LABELS[e.fromAccount] : null,
    to: e.toHolder ? names.get(e.toHolder) : e.toAccount ? ACCOUNT_LABELS[e.toAccount] : null,
    wineGallons: round2(e.wineGallons),
    proofGallons: round2(e.proofGallons),
    units: e.units || undefined,
    note: e.note ?? undefined,
    by: e.recordedBy,
    undone: undone.has(e.id) || undefined,
  };
}

export const TOOLS: Tool[] = [
  // ---------------- reading ----------------
  tool({
    name: "get_company",
    title: "Company overview",
    description: "The company this key belongs to, your role, its facilities, products and what the agents have waiting. Call this first.",
    input: z.object({}),
    readOnly: true,
    run: async (c) => {
      const drafts = await c.app.draftReader.forOrg(c.org.id);
      return {
        company: c.org.name,
        sample: c.org.sample || undefined,
        you: { name: c.who.name, role: ROLES[c.who.role].name, canDo: ROLES[c.who.role].does },
        facilities: c.plant.facilities.map((f) => ({ id: f.id, name: f.name, kind: FACILITY_KINDS[f.kind], registry: f.registry })),
        products: c.plant.skus.map((s) => ({ id: s.id, code: s.code, name: s.name, sizeMl: s.sizeMl, proof: s.proof, priceCents: s.priceCents })),
        draftsWaiting: drafts.filter((d) => d.status === "pending").length,
        today: c.now.toISOString().slice(0, 10),
      };
    },
  }),
  tool({
    name: "whats_where",
    title: "What's in every tank",
    description: "Every fermenter, still, receiver and tank at a facility with what is in it now (wine gallons, proof, proof gallons), the batch fermenting and its latest reading, plus the rickhouse totals and the three bond account balances.",
    input: z.object({ facility }),
    readOnly: true,
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      const ev = (await events(c)).filter((e) => e.facilityId === f.id);
      const vs = vesselStatuses(c.plant.vessels.filter((v) => v.facilityId === f.id), c.plant.batches, ev, c.now);
      const bs = barrelStates(c.plant.barrels.filter((b) => b.facilityId === f.id), ev, c.now);
      const aging = bs.filter((b) => b.status === "aging");
      return {
        facility: f.name,
        vessels: vs.map((v) => ({
          id: v.id,
          name: v.name,
          kind: VESSEL_KINDS[v.kind],
          wineGallons: round2(v.wineGallons),
          proof: round2(v.proof),
          proofGallons: round2(v.proofGallons),
          batch: v.batch ? { code: v.batch.code, spirit: v.batch.spirit, day: v.batch.days, gallons: v.batch.gallons, lastReading: v.batch.readings[0] ?? null } : null,
        })),
        rickhouse: { barrelsAging: aging.length, barrelsEmpty: bs.length - aging.length, proofGallons: round2(aging.reduce((s, b) => s + b.proofGallons, 0)) },
        bondAccounts: balances(ev),
      };
    },
  }),
  tool({
    name: "list_barrels",
    title: "Barrels",
    description: "Barrels at a facility with spirit, fill date, age, proof gallons, rack and last gauge. Filter by spirit, status or a search on number or rack.",
    input: z.object({ facility, status: z.enum(["aging", "empty", "all"]).default("aging"), spirit: z.string().optional(), search: z.string().optional(), limit: z.number().int().min(1).max(500).default(100) }),
    readOnly: true,
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      const bs = barrelStates(c.plant.barrels.filter((b) => b.facilityId === f.id), await events(c), c.now)
        .filter((b) => a.status === "all" || b.status === a.status)
        .filter((b) => !a.spirit || (b.spirit ?? "").toLowerCase().includes(a.spirit.toLowerCase()))
        .filter((b) => !a.search || `${b.number} ${b.rack ?? ""}`.toLowerCase().includes(a.search.toLowerCase()));
      return {
        count: bs.length,
        barrels: bs.slice(0, a.limit).map((b) => ({ id: b.id, number: b.number, status: b.status, spirit: b.spirit, filledOn: b.filledAt?.toISOString().slice(0, 10) ?? null, ageDays: b.ageDays, proofGallons: round2(b.proofGallons), proof: round2(b.proof), sizeGal: b.sizeGal, rack: b.rack, lastGauged: b.lastGaugedAt?.toISOString().slice(0, 10) ?? null, regaugeWaiting: b.pendingGauge || undefined })),
      };
    },
  }),
  tool({
    name: "get_history",
    title: "History of a tank or barrel",
    description: "Every ledger entry that touched one vessel or barrel, newest first.",
    input: z.object({ vessel: z.string().optional().describe("Vessel id or name"), barrel: z.string().optional().describe("Barrel id or number") }),
    readOnly: true,
    run: async (c, a) => {
      if (!a.vessel && !a.barrel) throw new InvalidEntry("Name a vessel or a barrel.");
      const id = a.barrel ? barrelIdFor(c, a.barrel) : vesselFor(c, a.vessel ?? "").id;
      const ev = await events(c);
      const names = holderNames(c.plant);
      return historyOf(id, ev).slice(0, 200).map((e) => entryView(e, names, reversedIds(ev)));
    },
  }),
  tool({
    name: "get_ledger",
    title: "Ledger entries",
    description: "Ledger entries at a facility for a month, newest first, optionally one kind of entry. Entry ids here are what undo_entry takes.",
    input: z.object({ facility, month: month.optional(), type: z.enum(EVENT_TYPES).optional() }),
    readOnly: true,
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      const m = a.month ?? monthOf(c.now);
      const ev = await events(c);
      const names = holderNames(c.plant);
      const undone = reversedIds(ev);
      return ev
        .filter((e) => e.facilityId === f.id && monthOf(e.happenedAt) === m && (!a.type || e.type === a.type))
        .sort((x, y) => y.happenedAt.getTime() - x.happenedAt.getTime())
        .map((e) => entryView(e, names, undone));
    },
  }),
  tool({
    name: "list_drafts",
    title: "Agent drafts",
    description: "Drafts the agents wrote that wait for a person: what each proposes, the rows it used and the fields that can be edited before approving.",
    input: z.object({ status: z.enum(["pending", "approved", "rejected", "all"]).default("pending") }),
    readOnly: true,
    run: async (c, a) => {
      const i = await inputs(c);
      return i.drafts
        .filter((d) => a.status === "all" || d.status === a.status)
        .map((d) => {
          const v = describe(d, i);
          return { id: d.id, agent: d.agent, month: d.month, status: d.status, title: v.title, summary: v.summary, source: v.source, flagged: v.flagged || undefined, proposal: v.proposal, rows: { head: v.rowsHead, cells: v.rows.map((r) => r.cells) }, editable: v.fields.map((f) => ({ key: f.key, label: f.label, value: f.value, unit: f.unit })), approveMeans: v.approveLabel };
        });
    },
  }),
  tool({
    name: "get_month",
    title: "Month reports and close status",
    description: "The TTB report drafts (5110.40, 5110.11, 5110.28, 5000.24) for a facility's month with every line, the excise due, whether it can close and what blocks it, and the filing packet once closed. Lines are simplified (D-013): a consultant maps them before filing.",
    input: z.object({ facility, month: month.optional().describe("Defaults to the oldest month not yet closed") }),
    readOnly: true,
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      const i = await inputs(c);
      const m = a.month ?? workingMonth(i.events, i.periods, f.id, c.now);
      const { reasons, reports: live } = closeBlockers({ events: i.events, names: holderNames(c.plant), drafts: i.drafts, periods: i.periods, facilityId: f.id, month: m, now: c.now });
      const status = statusOf(i.periods, f.id, m);
      const period = i.periods.find((p) => p.facilityId === f.id && p.month === m);
      const reports = closedReports(period) ?? live;
      return {
        facility: f.name,
        month: m,
        status,
        dueOn: dueDate(m).toISOString().slice(0, 10),
        exciseDue: reports.exciseDue,
        canClose: status !== "closed" && status !== "filed" && reasons.length === 0,
        blockers: status === "closed" || status === "filed" ? [] : reasons,
        formLinesReviewedBy: MAPPING.reviewedBy ?? "No one yet: expert review pending. Have a distilled spirits compliance expert check the lines before filing from them.",
        reports: reports.reports.map((r) => ({
          form: r.revision,
          title: r.title,
          balanced: r.balanced,
          lines: r.lines.filter((l) => l.value !== 0 || l.cells || l.flag).map((l) => ({ part: l.part, no: l.no, label: l.label, value: l.value, unit: l.unit, flag: l.flag, byKind: l.cells?.map((x) => ({ box: x.id, label: x.label, value: x.value })) })),
          linesNotListed: "zero",
        })),
        filingPacket: status === "closed" || status === "filed" ? packetFields(reports) : undefined,
        filed: period?.confirmation ? { on: period.filedAt?.toISOString(), confirmation: period.confirmation } : undefined,
      };
    },
  }),
  tool({
    name: "list_invoices",
    title: "Invoices",
    description: "Invoices with customer, dates, status (draft, issued, overdue, paid, void) and total in dollars.",
    input: z.object({ status: z.enum(["all", "draft", "issued", "overdue", "paid", "void"]).default("all"), customer: z.string().optional().describe("Customer id or name") }),
    readOnly: true,
    run: async (c, a) => {
      const [customers, invoices] = await Promise.all([c.app.salesReader.customers(c.org.id), c.app.salesReader.invoices(c.org.id)]);
      const today = c.now.toISOString().slice(0, 10);
      const name = new Map(customers.map((x) => [x.id, x.name]));
      return invoices
        .map((i) => ({ ...i, state: isOverdue(i, today) ? "overdue" : i.status }))
        .filter((i) => a.status === "all" || i.state === a.status)
        .filter((i) => !a.customer || i.customerId === a.customer || (name.get(i.customerId) ?? "").toLowerCase().includes(a.customer.toLowerCase()))
        .map((i) => ({ id: i.id, number: invoiceNumber(c.org.invoicePrefix, i.number), customer: name.get(i.customerId), issuedOn: i.issuedOn, dueOn: i.dueOn, status: i.state, total: invoiceTotal(i) / 100, lines: i.lines.map((l) => ({ description: l.description, qty: l.qty, unitPrice: l.unitCents / 100 })), paidOn: i.paidOn ?? undefined }));
    },
  }),
  tool({
    name: "list_customers",
    title: "Customers",
    description: "Customers with kind, payment terms, contact details and what each owes on issued invoices.",
    input: z.object({}),
    readOnly: true,
    run: async (c) => {
      const [customers, invoices] = await Promise.all([c.app.salesReader.customers(c.org.id), c.app.salesReader.invoices(c.org.id)]);
      return customers.map((x) => ({ id: x.id, name: x.name, kind: CUSTOMER_KINDS[x.kind], termsDays: x.terms, email: x.email, phone: x.phone, address: x.address, owes: invoices.filter((i) => i.customerId === x.id && i.status === "issued").reduce((s, i) => s + invoiceTotal(i), 0) / 100 }));
    },
  }),
  tool({
    name: "stock_on_hand",
    title: "Bottles on hand",
    description: "Bottled case goods on hand by product at each facility.",
    input: z.object({}),
    readOnly: true,
    run: async (c) => {
      const stock = caseGoods(await events(c));
      return c.plant.facilities.flatMap((f) => c.plant.skus.map((s) => ({ facility: f.name, product: s.name, code: s.code, bottles: stock.get(casesHolder(f.id, s.id)) ?? 0 }))).filter((r) => r.bottles !== 0);
    },
  }),
  tool({
    name: "get_team",
    title: "Team",
    description: "People in the company with their roles, and invitations not yet accepted.",
    input: z.object({}),
    readOnly: true,
    run: async (c) => {
      const t = await c.app.teamList.forOrg(c.org.id);
      return { members: t.members.map((m) => ({ name: m.name, email: m.email, role: ROLES[m.role].name })), invited: t.invites.filter((i) => !i.acceptedAt).map((i) => ({ email: i.email, role: ROLES[i.role].name })) };
    },
  }),

  // ---------------- the floor ----------------
  tool({
    name: "log_reading",
    title: "Log a fermenter reading",
    description: "Records gravity, temperature, ABV or pH for the batch in a fermenter.",
    input: z.object({ vessel: z.string().describe("Vessel id or name, e.g. FV-2"), gravity: z.number().optional(), tempF: z.number().optional(), abv: z.number().optional(), ph: z.number().optional(), note: z.string().optional(), at: when }),
    run: async (c, a) => {
      const v = vesselFor(c, a.vessel);
      const batch = c.plant.batches.find((b) => b.vesselId === v.id);
      await c.app.recordEntry.execute({ who: c.who, events: [readingEvent({ id: c.app.ids(), facilityId: v.facilityId, at: happenedAt(a.at, c.now), vesselId: v.id, batchId: batch?.id ?? null, gravity: a.gravity ?? null, tempF: a.tempF ?? null, abv: a.abv ?? null, ph: a.ph ?? null, note: a.note ?? null })] });
      return { ok: true, message: `Reading logged on ${v.name}.` };
    },
  }),
  tool({
    name: "start_mash",
    title: "Start a mash",
    description: "Starts a new batch in a fermenter.",
    input: z.object({ vessel: z.string(), spirit: z.string().describe("What it will become, e.g. Bourbon whiskey"), gallons, recipe: z.string().optional(), gravity: z.number().optional(), at: when }),
    run: async (c, a) => {
      const v = vesselFor(c, a.vessel);
      const id = await c.app.startMash.execute({ who: c.who, facilityId: v.facilityId, vesselId: v.id, spirit: a.spirit, recipe: a.recipe ?? null, gallons: a.gallons, gravity: a.gravity ?? null, at: happenedAt(a.at, c.now) });
      await after(c);
      return { ok: true, batchId: id, message: `Mash started in ${v.name}.` };
    },
  }),
  tool({
    name: "record_still_run",
    title: "Record a still run",
    description: "Records the heads, hearts and tails of a still run into their receivers (production account). Give wine gallons and proof for each cut.",
    input: z.object({
      fromVessel: z.string().optional().describe("The fermenter whose batch was distilled"),
      still: z.string().optional(),
      spirit: z.string().optional(),
      cuts: z.array(z.object({ cut: z.enum(["heads", "hearts", "tails"]), wineGallons: z.number().nonnegative(), proof: z.number().nonnegative(), tempF, receiver: z.string() })).min(1),
      at: when,
    }),
    run: async (c, a) => {
      const batch = a.fromVessel ? c.plant.batches.find((b) => b.vesselId === vesselFor(c, a.fromVessel ?? "").id) : undefined;
      const still = a.still ? vesselFor(c, a.still) : undefined;
      const receivers = a.cuts.map((x) => vesselFor(c, x.receiver));
      if (!a.cuts.some((x) => x.wineGallons > 0)) throw new InvalidEntry("Record at least one cut with its wine gallons and proof.");
      const run = { ids: c.app.ids, facilityId: receivers[0].facilityId, at: happenedAt(a.at, c.now), batchId: batch?.id ?? null, stillId: still?.id ?? null, spirit: batch?.spirit ?? a.spirit ?? "Spirit" };
      await c.app.recordEntry.execute({
        who: c.who,
        events: a.cuts.flatMap((x, n) => {
          if (!x.wineGallons) return [];
          const g = gauge({ gallons: x.wineGallons, proof: x.proof, tempF: x.tempF ?? null });
          return withReadings(stillRunEvents({ ...run, cuts: [{ cut: x.cut, wineGallons: g.wineGallons, proof: g.proof, receiverId: receivers[n].id }] }), g);
        }),
      });
      await after(c);
      return { ok: true, message: "Still run recorded." };
    },
  }),
  tool({
    name: "fill_barrels",
    title: "Fill barrels",
    description: "Fills empty barrels from a receiver or tank, moving spirit from production to storage. Same wine gallons and proof in each.",
    input: z.object({ fromVessel: z.string(), barrels: z.array(z.string()).min(1).describe("Barrel ids or numbers"), wineGallonsEach: gallons, proof: z.number().positive(), tempF, cooperage: z.enum(["new", "used"]).optional().describe("New or used cooperage, for 5110.40 Part III. Left out: new unless the barrel held spirits here before."), spirit: z.string(), at: when }),
    run: async (c, a) => {
      const from = vesselFor(c, a.fromVessel);
      const ids = new Set(a.barrels.map((b) => barrelIdFor(c, b)));
      const states = barrelStates(c.plant.barrels, await events(c), c.now).filter((b) => ids.has(b.id));
      const g = gauge({ gallons: a.wineGallonsEach, proof: a.proof, tempF: a.tempF ?? null });
      await c.app.recordEntry.execute({ who: c.who, events: withReadings(fillEvents({ ids: c.app.ids, facilityId: from.facilityId, at: happenedAt(a.at, c.now), barrels: states, fromVesselId: from.id, wineGallonsEach: g.wineGallons, proof: g.proof, spirit: a.spirit, cooperage: a.cooperage ?? null }), g) });
      await after(c);
      return { ok: true, message: `Filled ${states.length} barrel${states.length === 1 ? "" : "s"}.` };
    },
  }),
  tool({
    name: "regauge_barrel",
    title: "Regauge a barrel",
    description: "Logs a new gauge of an aging barrel. The Warehouse agent drafts the loss or gain for the back office to approve.",
    input: z.object({ barrel: z.string(), wineGallons: gallons, proof: z.number().positive(), tempF, at: when }),
    run: async (c, a) => {
      const id = barrelIdFor(c, a.barrel);
      const b = barrelStates(c.plant.barrels, await events(c), c.now).find((x) => x.id === id);
      if (!b) throw new InvalidEntry("No such barrel.");
      const g = gauge({ gallons: a.wineGallons, proof: a.proof, tempF: a.tempF ?? null });
      await c.app.recordEntry.execute({ who: c.who, events: withReadings([gaugeEvent({ id: c.app.ids(), facilityId: b.facilityId, at: happenedAt(a.at, c.now), barrel: b, wineGallons: g.wineGallons, proof: g.proof })], g) });
      await after(c);
      return { ok: true, message: `Regauge of ${b.number} logged. The Warehouse agent drafted the difference.` };
    },
  }),
  tool({
    name: "dump_barrel",
    title: "Dump a barrel",
    description: "Dumps a barrel into a tank, moving it from storage to processing. Give the dump gauge if it was measured.",
    input: z.object({ barrel: z.string(), intoVessel: z.string(), wineGallons: z.number().positive().optional(), proof: z.number().positive().optional(), tempF, at: when }),
    run: async (c, a) => {
      const id = barrelIdFor(c, a.barrel);
      const b = barrelStates(c.plant.barrels, await events(c), c.now).find((x) => x.id === id);
      if (!b) throw new InvalidEntry("No such barrel.");
      const into = vesselFor(c, a.intoVessel);
      const g = a.wineGallons && a.proof ? gauge({ gallons: a.wineGallons, proof: a.proof, tempF: a.tempF ?? null }) : null;
      await c.app.recordEntry.execute({ who: c.who, events: withReadings(dumpEvents({ ids: c.app.ids, facilityId: b.facilityId, at: happenedAt(a.at, c.now), barrel: b, intoVesselId: into.id, gauge: g }), g) });
      await after(c);
      return { ok: true, message: `${b.number} dumped into ${into.name}.` };
    },
  }),
  tool({
    name: "move_to_processing",
    title: "Move spirit to processing",
    description: "Moves unaged spirit from a receiver to a processing tank (production to processing).",
    input: z.object({ fromVessel: z.string(), intoVessel: z.string(), wineGallons: gallons, proof: z.number().positive(), tempF, at: when }),
    run: async (c, a) => {
      const from = vesselFor(c, a.fromVessel);
      const into = vesselFor(c, a.intoVessel);
      const g = gauge({ gallons: a.wineGallons, proof: a.proof, tempF: a.tempF ?? null });
      await c.app.recordEntry.execute({ who: c.who, events: withReadings([toProcessingEvent({ id: c.app.ids(), facilityId: from.facilityId, at: happenedAt(a.at, c.now), fromVesselId: from.id, intoVesselId: into.id, wineGallons: g.wineGallons, proof: g.proof })], g) });
      await after(c);
      return { ok: true, message: `Moved to ${into.name}.` };
    },
  }),
  tool({
    name: "record_bottling",
    title: "Record a bottling run",
    description: "Bottles from a processing tank into case goods (still in bond).",
    input: z.object({ fromVessel: z.string(), product: z.string().describe("Product id, code or name"), bottles: z.number().int().positive(), lossProofGallons: z.number().nonnegative().optional(), at: when }),
    run: async (c, a) => {
      const tank = vesselFor(c, a.fromVessel);
      const sku = skuFor(c, a.product);
      await c.app.recordEntry.execute({ who: c.who, events: bottleEvents({ ids: c.app.ids, facilityId: tank.facilityId, at: happenedAt(a.at, c.now), fromVesselId: tank.id, sku, units: a.bottles, tank: holderContents(await events(c)).get(tank.id), lossProofGallons: a.lossProofGallons ?? null }) });
      await after(c);
      return { ok: true, message: `${a.bottles} bottles of ${sku.name} recorded.` };
    },
  }),
  tool({
    name: "remove_taxpaid",
    title: "Remove bottles taxpaid",
    description: "Moves bottles out of bond (to the tasting room, a pickup or a sale). This is what excise is owed on.",
    input: z.object({ facility, product: z.string(), bottles: z.number().int().positive(), channel: z.string().default("tasting room"), note: z.string().optional(), at: when }),
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      const sku = skuFor(c, a.product);
      await c.app.recordEntry.execute({ who: c.who, events: [removalEvent({ id: c.app.ids(), facilityId: f.id, at: happenedAt(a.at, c.now), sku, units: a.bottles, channel: a.channel, note: a.note ?? null, data: shelfData(c.plant.facilities, f.id, a.channel) })] });
      await after(c);
      return { ok: true, message: `${a.bottles} bottles of ${sku.name} removed taxpaid.` };
    },
  }),
  tool({
    name: "record_loss",
    title: "Record a loss",
    description: "Records a spill, leak or breakage in proof gallons, from an account and optionally a vessel or barrel.",
    input: z.object({ facility, account: z.enum(["production", "storage", "processing"]), proofGallons: z.number().positive(), note: z.string().min(1), vessel: z.string().optional(), barrel: z.string().optional(), at: when }),
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      const holderId = a.barrel ? barrelIdFor(c, a.barrel) : a.vessel ? vesselFor(c, a.vessel).id : null;
      await c.app.recordEntry.execute({ who: c.who, events: [lossEvent({ id: c.app.ids(), facilityId: f.id, at: happenedAt(a.at, c.now), account: a.account, holderId, proofGallons: a.proofGallons, note: a.note })] });
      await after(c);
      return { ok: true, message: "Loss recorded." };
    },
  }),
  tool({
    name: "undo_entry",
    title: "Undo an entry",
    description: "Reverses a ledger entry by id (from get_ledger or get_history). The original stays visible with a reversing entry beside it. Refused in a closed month.",
    input: z.object({ entryId: z.string() }),
    run: async (c, a) => {
      await c.app.reverseEntry.execute({ who: c.who, eventId: a.entryId });
      await after(c);
      return { ok: true, message: "Undone." };
    },
  }),

  // ---------------- agents and the month ----------------
  tool({
    name: "approve_draft",
    title: "Approve an agent draft",
    description: "Approves a draft from list_drafts, posting what it proposes. Optionally change its editable fields first.",
    input: z.object({ draftId: z.string(), edits: z.record(z.string(), z.number()).optional().describe("Editable field key to new value") }),
    run: async (c, a) => {
      if (a.edits && Object.keys(a.edits).length) await c.app.editDraft.execute({ who: c.who, draftId: a.draftId, values: Object.fromEntries(Object.entries(a.edits).map(([k, v]) => [k, String(v)])) });
      await c.app.approveDraft.execute({ who: c.who, draftId: a.draftId });
      await after(c);
      return { ok: true, message: "Approved." };
    },
  }),
  tool({
    name: "reject_draft",
    title: "Send a draft back",
    description: "Rejects an agent draft with a reason. Nothing is posted.",
    input: z.object({ draftId: z.string(), reason: z.string().optional() }),
    run: async (c, a) => {
      await c.app.rejectDraft.execute({ who: c.who, draftId: a.draftId, reason: a.reason ?? null });
      await after(c);
      return { ok: true, message: "Sent back." };
    },
  }),
  tool({
    name: "close_month",
    title: "Close a month",
    description: "Closes a facility's month: locks its entries and builds the filing packet. Refused with the list of blockers if anything is open. It files nothing.",
    input: z.object({ facility, month }),
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      await c.app.closeMonth.execute({ who: c.who, facilityId: f.id, month: a.month });
      await after(c);
      return { ok: true, message: `${a.month} closed at ${f.name}. Read the filing packet with get_month.` };
    },
  }),
  tool({
    name: "mark_filed",
    title: "Record the Pay.gov confirmation",
    description: "After a person has filed in Pay.gov, records the confirmation number against the closed month.",
    input: z.object({ facility, month, confirmation: z.string().min(4) }),
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      await c.app.markFiled.execute({ who: c.who, facilityId: f.id, month: a.month, confirmation: a.confirmation });
      return { ok: true, message: "Marked filed." };
    },
  }),
  tool({
    name: "import_pos_sales",
    title: "Import tasting room sales",
    description: "Imports point-of-sale CSV text with the header date,sku,units,channel. The Reconciler compares it with bottles removed taxpaid.",
    input: z.object({ facility, csv: z.string().min(10) }),
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      const note = await c.app.importPosSales.execute({ who: c.who, facilityId: f.id, csv: a.csv });
      await after(c);
      return { ok: true, message: note };
    },
  }),
  tool({
    name: "add_supplier_invoice",
    title: "Add a supplier invoice",
    description: "Adds a grain, bottle or freight bill. Each line: item, qty, unit, unit price, account (optional). The Capture agent drafts the receipt.",
    input: z.object({ facility, supplier: z.string(), reference: z.string().optional(), billedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), lines: z.array(z.object({ item: z.string(), qty: z.number().positive(), unit: z.string().default("each"), unitPrice: z.number().nonnegative(), account: z.string().optional() })).min(1) }),
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      const text = a.lines.map((l) => [l.item.replace(/,/g, " "), l.qty, l.unit, l.unitPrice.toFixed(2), l.account ?? ""].join(", ").replace(/, $/, "")).join("\n");
      await c.app.addSupplierBill.execute({ who: c.who, facilityId: f.id, supplier: a.supplier, reference: a.reference ?? null, billedOn: a.billedOn, lines: text });
      await after(c);
      return { ok: true, message: "Supplier invoice added." };
    },
  }),

  // ---------------- invoicing ----------------
  tool({
    name: "add_customer",
    title: "Add a customer",
    description: "Adds a customer to invoice.",
    input: z.object({ name: z.string(), kind: z.enum(["distributor", "retailer", "restaurant", "consumer"]).default("retailer"), termsDays: z.number().int().min(0).default(30), email: z.string().optional(), phone: z.string().optional(), address: z.string().optional() }),
    run: async (c, a) => {
      const id = await c.app.addCustomer.execute({ who: c.who, name: a.name, kind: a.kind as CustomerKind, terms: a.termsDays, email: a.email ?? null, phone: a.phone ?? null, address: a.address ?? null });
      return { ok: true, customerId: id };
    },
  }),
  tool({
    name: "list_orders",
    title: "List orders",
    description: "Customer orders with their bottles, the lots kept for them, prices and status, plus how many bottles of each product are free to sell.",
    input: z.object({ status: z.enum(["open", "delivered", "cancelled", "all"]).default("open") }),
    readOnly: true,
    run: async (c, a) => {
      if (!can(c.who.role, "invoice")) throw new NotAllowed("invoice");
      const [orders, customers, events] = await Promise.all([c.app.orderReader.orders(c.org.id), c.app.salesReader.customers(c.org.id), c.app.ledgerReader.forOrg(c.org.id)]);
      const lots = lotsOf(events, c.plant.skus, orders);
      const code = new Map(lots.map((l) => [l.id, l.code]));
      const product = new Map(c.plant.skus.map((s) => [s.id, s.name]));
      return {
        orders: orders
          .filter((o) => a.status === "all" || o.status === a.status)
          .map((o) => ({ id: o.id, number: orderNumber(o.number), customer: customers.find((x) => x.id === o.customerId)?.name, status: o.status, orderedOn: o.orderedOn, wantedOn: o.wantedOn, total: orderTotal(o) / 100, lines: o.lines.map((l) => ({ product: product.get(l.skuId), bottles: l.units, price: l.unitCents / 100, lots: l.lots.map((x) => ({ lot: code.get(x.lotId), bottles: x.units })) })) })),
        lots: lots.filter((l) => l.left > 0).map((l) => ({ lot: l.code, product: product.get(l.skuId), left: l.left, free: l.free })),
      };
    },
  }),
  tool({
    name: "save_order",
    title: "Write or change an order",
    description: "Enters a customer's order and keeps its bottles by lot, oldest first unless a lot is named. The price comes from the customer's price list unless given. Records nothing in the ledger until deliver_order.",
    input: z.object({
      orderId: z.string().optional(),
      customer: z.string().describe("Customer id or exact name"),
      facility,
      orderedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      wantedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      lines: z.array(z.object({ product: z.string(), bottles: z.number().int().positive(), price: z.number().nonnegative().optional().describe("Dollars per bottle"), lot: z.string().optional().describe("A lot code from list_orders") })).min(1),
      notes: z.string().optional(),
    }),
    run: async (c, a) => {
      const [orders, customers, events] = await Promise.all([c.app.orderReader.orders(c.org.id), c.app.salesReader.customers(c.org.id), c.app.ledgerReader.forOrg(c.org.id)]);
      const cust = customers.find((x) => x.id === a.customer || x.name.toLowerCase() === a.customer.toLowerCase());
      if (!cust) throw new InvalidEntry(`No customer called ${a.customer}. Add them with add_customer.`);
      const lots = lotsOf(events, c.plant.skus, orders);
      const lines = a.lines.map((l) => {
        const lot = l.lot ? lots.find((x) => x.code === l.lot) : null;
        if (l.lot && !lot) throw new InvalidEntry(`No lot called ${l.lot}.`);
        return { skuId: skuFor(c, l.product).id, units: l.bottles, unitCents: l.price === undefined ? null : Math.round(l.price * 100), lotId: lot?.id ?? null };
      });
      const id = await c.app.saveOrder.execute({ who: c.who, id: a.orderId ?? null, facilityId: facilityFor(c, a.facility).id, customerId: cust.id, orderedOn: a.orderedOn ?? c.now.toISOString().slice(0, 10), wantedOn: a.wantedOn ?? null, lines, notes: a.notes ?? null });
      return { ok: true, orderId: id, pickListUrl: `${c.app.appUrl.replace(/\/$/, "")}/app/orders/${id}` };
    },
  }),
  tool({
    name: "deliver_order",
    title: "Mark an order delivered",
    description: "Marks an open order delivered: its bottles post as removed taxpaid and an issued invoice is written. Ask before calling; it creates an excise liability.",
    input: z.object({ orderId: z.string(), deliveredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
    run: async (c, a) => {
      const invoiceId = await c.app.deliverOrder.execute({ who: c.who, id: a.orderId, deliveredOn: a.deliveredOn ?? c.now.toISOString().slice(0, 10) });
      await after(c);
      return { ok: true, invoiceId, printUrl: `${c.app.appUrl.replace(/\/$/, "")}/app/invoices/${invoiceId}` };
    },
  }),
  tool({
    name: "cost_of_goods",
    title: "Cost of goods",
    description: "Cost per bottle and per case for each product, margin by product and customer channel, and the last three months' cost of goods. `missing` names prices nobody has set, which make a figure too low.",
    input: z.object({ since: z.string().regex(/^\d{4}-\d{2}$/).optional().describe("First month for the margins, e.g. 2026-01") }),
    readOnly: true,
    run: async (c, a) => {
      if (!can(c.who.role, "close")) throw new NotAllowed("close");
      const [events, rates, invoices, customers] = await Promise.all([c.app.ledgerReader.forOrg(c.org.id), c.app.costRates.forOrg(c.org.id), c.app.salesReader.invoices(c.org.id), c.app.salesReader.customers(c.org.id)]);
      const { skus } = c.plant;
      const book = costBook(events, rates);
      const since = a.since ?? `${c.now.getUTCFullYear()}-01`;
      const names = (m: Set<string>) => [...m].map((k) => (k.includes(" ") ? k : rateName(k, skus)));
      const dollars = (cents: number) => Math.round(cents) / 100;
      const month = monthOf(c.now);
      return {
        products: skus.map((s) => {
          const x = bottleCost(book, s.id);
          return { product: s.name, perBottle: x ? dollars(x.perBottle) : null, perCase: x ? dollars(x.perBottle * s.casePack) : null, bottlesPerCase: s.casePack, missing: x ? names(x.missing) : [] };
        }),
        margins: margins(invoiceSales(invoices, new Map(customers.map((x) => [x.id, x.kind]))).filter((s) => s.on.slice(0, 7) >= since), book, skus).map((r) => ({ product: skus.find((s) => s.id === r.skuId)?.name, channel: r.channel, bottles: r.units, sales: dollars(r.revenueCents), cost: dollars(r.costCents), excise: dollars(r.exciseCents), margin: dollars(r.marginCents), missing: names(r.missing) })),
        months: [prevMonth(prevMonth(month)), prevMonth(month), month].map((x) => ({ month: x, facilities: c.plant.facilities.flatMap((f) => { const v = monthlyCost(book, f.id, x); return v ? [{ facility: f.name, costOfGoods: dollars(v.cogsCents), complete: v.complete }] : []; }) })),
      };
    },
  }),
  tool({
    name: "save_invoice",
    title: "Write or change a draft invoice",
    description: "Creates a draft invoice, or replaces a draft's contents when invoiceId is given. Lines with a product are bottles; others are anything else (delivery, merchandise). Nothing is recorded until issue_invoice.",
    input: z.object({
      invoiceId: z.string().optional(),
      customer: z.string().describe("Customer id or exact name"),
      facility,
      issuedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      lines: z.array(z.object({ product: z.string().optional(), description: z.string().optional(), qty: z.number().positive(), unitPrice: z.number().nonnegative().optional().describe("Dollars. Defaults to the product's price") })).min(1),
      notes: z.string().optional(),
      removeTaxpaid: z.boolean().default(true).describe("Record the bottles as removed taxpaid when issued"),
    }),
    run: async (c, a) => {
      const customers = await c.app.salesReader.customers(c.org.id);
      const cust = customers.find((x) => x.id === a.customer || x.name.toLowerCase() === a.customer.toLowerCase());
      if (!cust) throw new InvalidEntry(`No customer called ${a.customer}. Add them with add_customer.`);
      const f = facilityFor(c, a.facility);
      const lines = a.lines.map((l) => {
        const sku = l.product ? skuFor(c, l.product) : null;
        return { skuId: sku?.id ?? null, description: l.description ?? sku?.name ?? "", qty: l.qty, unitCents: Math.round((l.unitPrice ?? (sku ? sku.priceCents / 100 : 0)) * 100) };
      });
      const id = await c.app.saveInvoice.execute({ who: c.who, id: a.invoiceId ?? null, facilityId: f.id, customerId: cust.id, issuedOn: a.issuedOn ?? c.now.toISOString().slice(0, 10), lines, notes: a.notes ?? null, removeTaxpaid: a.removeTaxpaid });
      return { ok: true, invoiceId: id, printUrl: `${c.app.appUrl.replace(/\/$/, "")}/app/invoices/${id}` };
    },
  }),
  tool({
    name: "issue_invoice",
    title: "Issue an invoice",
    description: "Issues a draft invoice. If it carries bottles and removeTaxpaid is on, their taxpaid removal posts to the ledger.",
    input: z.object({ invoiceId: z.string() }),
    run: async (c, a) => {
      await c.app.issueInvoice.execute({ who: c.who, id: a.invoiceId });
      await after(c);
      return { ok: true, message: "Issued.", printUrl: `${c.app.appUrl.replace(/\/$/, "")}/app/invoices/${a.invoiceId}` };
    },
  }),
  tool({
    name: "mark_invoice_paid",
    title: "Mark an invoice paid",
    description: "Marks an issued invoice paid.",
    input: z.object({ invoiceId: z.string(), paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
    run: async (c, a) => {
      await c.app.markInvoicePaid.execute({ who: c.who, id: a.invoiceId, paidOn: a.paidOn ?? c.now.toISOString().slice(0, 10) });
      return { ok: true, message: "Marked paid." };
    },
  }),
  tool({
    name: "void_invoice",
    title: "Void an invoice",
    description: "Voids an issued invoice and reverses its taxpaid removal if it recorded one. The number is kept.",
    input: z.object({ invoiceId: z.string() }),
    run: async (c, a) => {
      await c.app.voidInvoice.execute({ who: c.who, id: a.invoiceId });
      await after(c);
      return { ok: true, message: "Voided." };
    },
  }),

  // ---------------- setup ----------------
  tool({
    name: "add_facility",
    title: "Add a facility",
    description: "Adds a facility: a distillery (DSP), tasting room or bonded warehouse. Owners only.",
    input: z.object({ name: z.string(), kind: z.enum(["dsp", "tasting_room", "warehouse"]).default("dsp"), registry: z.string().optional(), location: z.string().optional() }),
    run: async (c, a) => ({ ok: true, facilityId: await c.app.addFacility.execute({ who: c.who, name: a.name, kind: a.kind as FacilityKind, registry: a.registry ?? null, location: a.location ?? null }) }),
  }),
  tool({
    name: "add_vessel",
    title: "Add a vessel",
    description: "Adds a fermenter, still, receiver, feints tank or proofing tank to a facility.",
    input: z.object({ facility, name: z.string(), kind: z.enum(["fermenter", "still", "receiver", "feints", "proofing"]), capacityGal: z.number().positive().optional() }),
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      return { ok: true, vesselId: await c.app.addVessel.execute({ who: c.who, facilityId: f.id, name: a.name, kind: a.kind as VesselKind, capacityGal: a.capacityGal ?? null }) };
    },
  }),
  tool({
    name: "add_barrels",
    title: "Add empty barrels",
    description: "Adds numbered empty barrels, e.g. prefix SD- starting at 341, count 20.",
    input: z.object({ facility, prefix: z.string(), start: z.number().int().min(0), count: z.number().int().min(1).max(500), sizeGal: z.number().positive().default(53), cooperage: z.string().optional(), charLevel: z.string().optional(), rack: z.string().optional() }),
    run: async (c, a) => {
      const f = facilityFor(c, a.facility);
      await c.app.addBarrels.execute({ who: c.who, facilityId: f.id, prefix: a.prefix, start: a.start, count: a.count, sizeGal: a.sizeGal, cooperage: a.cooperage ?? null, charLevel: a.charLevel ?? null, rack: a.rack ?? null });
      return { ok: true, message: `${a.count} barrels added.` };
    },
  }),
  tool({
    name: "move_barrel",
    title: "Move a barrel",
    description: "Records a barrel's new rack position.",
    input: z.object({ barrel: z.string(), rack: z.string() }),
    run: async (c, a) => {
      await c.app.moveBarrel.execute({ who: c.who, barrelId: barrelIdFor(c, a.barrel), rack: a.rack });
      return { ok: true, message: "Moved." };
    },
  }),
  tool({
    name: "add_product",
    title: "Add a product",
    description: "Adds a bottled product (SKU) used by bottling, removals and invoices.",
    input: z.object({ code: z.string(), name: z.string(), sizeMl: z.number().int().positive(), proof: z.number().positive(), price: z.number().nonnegative().describe("Wholesale price in dollars") }),
    run: async (c, a) => ({ ok: true, productId: await c.app.addSku.execute({ who: c.who, code: a.code, name: a.name, sizeMl: a.sizeMl, proof: a.proof, priceCents: Math.round(a.price * 100) }) }),
  }),
  tool({
    name: "invite_member",
    title: "Invite someone",
    description: "Invites a person by email as Owner, Back office (bookkeeper) or Floor (staff). Owners only.",
    input: z.object({ email: z.string().email(), role: z.enum(["owner", "bookkeeper", "staff"]) }),
    run: async (c, a) => {
      await c.app.inviteMember.execute({ who: c.who, email: a.email, role: a.role as Role });
      return { ok: true, message: `Invited. They join the first time they sign in as ${a.email}.` };
    },
  }),
];
