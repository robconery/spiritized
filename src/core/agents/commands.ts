import { type Actor, RecordEntry } from "../floor/commands";
import type { PeriodWriter } from "../close/ports";
import type { PeriodReader } from "../close/queries";
import { InvalidEntry, monthOf } from "../ledger/model";
import type { LedgerReader } from "../ledger/queries";
import type { PlantReader } from "../plant/queries";
import type { Clock, IdGen, Logger, Mailer } from "../shared/ports";
import { must } from "../tenancy/model";
import type { TeamList } from "../tenancy/queries";
import { type AgentInputs, DraftNotPending, applyEdits, describe, monthReadyMail, parseBillLines, parsePosCsv, proposalEvents, runAgents } from "./model";
import type { DraftWriter, InputsWriter } from "./ports";
import type { DraftReader, InputsReader } from "./queries";

type Reads = { ledger: LedgerReader; plant: PlantReader; inputs: InputsReader; drafts: DraftReader; periods: PeriodReader; clock: Clock };

async function gather(r: Reads, orgId: string): Promise<AgentInputs> {
  const [events, plant, pos, bills, drafts, periods] = await Promise.all([
    r.ledger.forOrg(orgId),
    r.plant.forOrg(orgId),
    r.inputs.posSales(orgId),
    r.inputs.bills(orgId),
    r.drafts.forOrg(orgId),
    r.periods.forOrg(orgId),
  ]);
  return { events, plant, pos, bills, drafts, periods, now: r.clock.now() };
}

/** Runs the agents and stores the drafts they propose. When a month becomes ready, emails the people who close it. */
export class RunAgents {
  constructor(private readonly d: Reads & { writer: DraftWriter; ids: IdGen; mailer: Mailer; team: TeamList; log: Logger; appUrl: string; company: (orgId: string) => Promise<string> }) {}

  async execute(input: { orgId: string }): Promise<void> {
    const i = await gather(this.d, input.orgId);
    const { add, supersede } = runAgents(i);
    const now = this.d.clock.now();
    for (const id of supersede) await this.d.writer.decide(input.orgId, id, "superseded", "Close agent", now, "Newer work came in");
    if (!add.length) return;
    const rows = add.map((c) => ({ ...c, id: `d_${this.d.ids.next()}`, orgId: input.orgId, createdAt: now }));
    await this.d.writer.add(rows);
    for (const c of rows.filter((r) => r.agent === "close")) {
      const view = describe({ ...c, status: "pending", editedBy: null, decidedBy: null, decidedAt: null, reason: null }, i);
      const reports = view.reports;
      if (!reports) continue;
      const facility = i.plant.facilities.find((f) => f.id === c.facilityId)?.name ?? "your distillery";
      const team = await this.d.team.forOrg(input.orgId);
      const company = await this.d.company(input.orgId);
      const mail = monthReadyMail({ company, facility, month: c.month, reports, flagged: reports.reports.flatMap((r) => r.lines).filter((l) => l.flag).length, link: `${this.d.appUrl}/app` });
      for (const m of team.members.filter((x) => x.role !== "staff")) {
        const sent = await this.d.mailer.send({ to: m.email, subject: mail.subject, html: mail.html, text: mail.text });
        if (!sent) this.d.log.warn("month-ready email not sent", { orgId: input.orgId });
      }
    }
  }
}

/** Approves a draft: posts the events it proposes, or marks the month ready to close. */
export class ApproveDraft {
  constructor(private readonly d: Reads & { writer: DraftWriter; record: RecordEntry; periodWriter: PeriodWriter; ids: IdGen }) {}

  async execute(input: { who: Actor; draftId: string }): Promise<void> {
    must(input.who.role, "approve");
    const i = await gather(this.d, input.who.orgId);
    const draft = i.drafts.find((x) => x.id === input.draftId);
    if (!draft) throw new InvalidEntry("That draft wasn't found.");
    if (draft.status !== "pending") throw new DraftNotPending();
    const now = this.d.clock.now();
    if (draft.agent === "close") {
      must(input.who.role, "close");
      await this.d.periodWriter.markReady({ id: `p_${this.d.ids.next()}`, orgId: input.who.orgId, facilityId: draft.facilityId, month: draft.month, status: "ready", readyAt: now, closedAt: null, closedBy: null, packet: null, filedAt: null, confirmation: null });
    } else {
      const events = proposalEvents(draft, i, () => this.d.ids.next());
      await this.d.record.execute({ who: input.who, events: events.map((e) => ({ ...e, draftId: draft.id })), draftId: draft.id });
    }
    await this.d.writer.decide(input.who.orgId, draft.id, "approved", input.who.name, now, null);
  }
}

/** Rejects a draft. The agent won't propose the same thing again; new work makes a new draft. */
export class RejectDraft {
  constructor(private readonly d: { drafts: DraftReader; writer: DraftWriter; clock: Clock }) {}

  async execute(input: { who: Actor; draftId: string; reason: string | null }): Promise<void> {
    must(input.who.role, "approve");
    const draft = (await this.d.drafts.forOrg(input.who.orgId)).find((x) => x.id === input.draftId);
    if (!draft) throw new InvalidEntry("That draft wasn't found.");
    if (draft.status !== "pending") throw new DraftNotPending();
    await this.d.writer.decide(input.who.orgId, draft.id, "rejected", input.who.name, this.d.clock.now(), input.reason?.trim() || null);
  }
}

/** Changes the values in a draft before it is approved. */
export class EditDraft {
  constructor(private readonly d: Reads & { writer: DraftWriter }) {}

  async execute(input: { who: Actor; draftId: string; values: Record<string, string> }): Promise<void> {
    must(input.who.role, "approve");
    const i = await gather(this.d, input.who.orgId);
    const draft = i.drafts.find((x) => x.id === input.draftId);
    if (!draft) throw new InvalidEntry("That draft wasn't found.");
    if (draft.status !== "pending") throw new DraftNotPending();
    const params = applyEdits(draft, describe(draft, i), input.values);
    await this.d.writer.edit(input.who.orgId, draft.id, params, input.who.name);
  }
}

/** Imports point-of-sale sales from a CSV for the Reconciler. Resolves with a note on rows skipped. */
export class ImportPosSales {
  constructor(private readonly d: { inputs: InputsWriter; plant: PlantReader; ids: IdGen; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string; csv: string }): Promise<string> {
    must(input.who.role, "approve");
    const plant = await this.d.plant.forOrg(input.who.orgId);
    if (!plant.facilities.some((f) => f.id === input.facilityId)) throw new InvalidEntry("Pick one of your facilities.");
    const { rows, problems } = parsePosCsv(input.csv, new Map(plant.skus.map((s) => [s.code, s.id])));
    if (!rows.length) throw new InvalidEntry(problems[0] ?? "No sales found in the file.");
    const now = this.d.clock.now();
    await this.d.inputs.addPosSales(rows.map((r) => ({ ...r, id: this.d.ids.next(), orgId: input.who.orgId, facilityId: input.facilityId, importedAt: now })));
    return `Imported ${rows.length} sale${rows.length === 1 ? "" : "s"}.${problems.length ? ` Skipped ${problems.length}: ${problems.slice(0, 3).join(" ")}` : ""}`;
  }
}

/** Adds a supplier invoice for Capture to turn into a receipt draft. */
export class AddSupplierBill {
  constructor(private readonly d: { inputs: InputsWriter; plant: PlantReader; ids: IdGen; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string; supplier: string; reference: string | null; billedOn: string; lines: string }): Promise<string> {
    must(input.who.role, "approve");
    const plant = await this.d.plant.forOrg(input.who.orgId);
    if (!plant.facilities.some((f) => f.id === input.facilityId)) throw new InvalidEntry("Pick one of your facilities.");
    if (!input.supplier.trim()) throw new InvalidEntry("Who sent the invoice?");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.billedOn) || input.billedOn > monthOf(this.d.clock.now()) + "-31") throw new InvalidEntry("Pick the invoice date.");
    const id = this.d.ids.next();
    await this.d.inputs.addBill({ id, orgId: input.who.orgId, facilityId: input.facilityId, supplier: input.supplier.trim(), reference: input.reference?.trim() || null, billedOn: input.billedOn, lines: parseBillLines(input.lines), createdBy: input.who.name, createdAt: this.d.clock.now() });
    return id;
  }
}
