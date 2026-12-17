import type { DraftReader } from "../agents/queries";
import type { Actor } from "../floor/commands";
import { exceptions, monthLabel, monthOf, monthStart, nextMonth } from "../ledger/model";
import type { LedgerReader } from "../ledger/queries";
import type { PlantReader } from "../plant/queries";
import { packetFields, reportsWithFlags } from "../reports/model";
import type { Clock } from "../shared/ports";
import { must } from "../tenancy/model";
import { holderNames } from "../agents/model";
import { CannotClose, cleanConfirmation, statusOf } from "./model";
import type { PeriodWriter } from "./ports";
import type { PeriodReader } from "./queries";

/** Closes a month: locks its entries and stores the filing packet. Refuses with the list of what is left. */
export class CloseMonth {
  constructor(private readonly d: { ledger: LedgerReader; plant: PlantReader; drafts: DraftReader; periods: PeriodReader; writer: PeriodWriter; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string; month: string }): Promise<void> {
    must(input.who.role, "close");
    const [events, plant, drafts, periods] = await Promise.all([
      this.d.ledger.forOrg(input.who.orgId),
      this.d.plant.forOrg(input.who.orgId),
      this.d.drafts.forOrg(input.who.orgId),
      this.d.periods.forOrg(input.who.orgId),
    ]);
    const now = this.d.clock.now();
    const reasons: string[] = [];
    const status = statusOf(periods, input.facilityId, input.month);
    if (status === "closed" || status === "filed") reasons.push(`${monthLabel(input.month)} is already closed.`);
    if (input.month >= monthOf(now)) reasons.push(`${monthLabel(input.month)} hasn't ended.`);
    const earlierOpen = [...new Set(events.filter((e) => e.facilityId === input.facilityId).map((e) => monthOf(e.happenedAt)))].filter((m) => m < input.month && statusOf(periods, input.facilityId, m) !== "closed" && statusOf(periods, input.facilityId, m) !== "filed");
    if (earlierOpen.length) reasons.push(`Close ${monthLabel(earlierOpen[0])} first.`);
    const pending = drafts.filter((x) => x.status === "pending" && x.agent !== "close" && x.facilityId === input.facilityId && x.month <= input.month);
    if (pending.length) reasons.push(`${pending.length} agent draft${pending.length === 1 ? " is" : "s are"} waiting for a decision.`);
    const end = monthStart(nextMonth(input.month));
    const ex = exceptions(events.filter((e) => e.facilityId === input.facilityId && e.happenedAt < end), holderNames(plant));
    for (const x of ex) reasons.push(x.message);
    const reports = reportsWithFlags(events, input.facilityId, input.month);
    for (const r of reports.reports) if (!r.balanced) reasons.push(`${r.id} doesn't balance.`);
    if (reasons.length) throw new CannotClose(reasons);
    await this.d.writer.close(input.who.orgId, input.facilityId, input.month, input.who.name, now, { reports, fields: packetFields(reports), closedBy: input.who.name, closedAt: now.toISOString() });
  }
}

/** Records the Pay.gov confirmation number once a person has filed. */
export class MarkFiled {
  constructor(private readonly d: { periods: PeriodReader; writer: PeriodWriter; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string; month: string; confirmation: string }): Promise<void> {
    must(input.who.role, "close");
    const periods = await this.d.periods.forOrg(input.who.orgId);
    if (statusOf(periods, input.facilityId, input.month) !== "closed") throw new CannotClose(["Close the month before marking it filed."]);
    const c = cleanConfirmation(input.confirmation);
    if (c.length < 4) throw new CannotClose(["Enter the confirmation number Pay.gov gave you."]);
    await this.d.writer.markFiled(input.who.orgId, input.facilityId, input.month, c, this.d.clock.now());
  }
}
