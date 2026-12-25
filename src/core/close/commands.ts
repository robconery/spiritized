import type { DraftReader } from "../agents/queries";
import type { Actor } from "../floor/commands";
import type { LedgerReader } from "../ledger/queries";
import type { PlantReader } from "../plant/queries";
import { MAPPING, packetFields } from "../reports/model";
import type { Clock } from "../shared/ports";
import { must } from "../tenancy/model";
import { holderNames } from "../agents/model";
import { CannotClose, cleanConfirmation, closeBlockers, statusOf } from "./model";
import type { PeriodWriter } from "./ports";
import type { PeriodReader } from "./queries";

/** Closes a month: locks its entries and stores the filing packet. Refuses with the list of what is left. */
export class CloseMonth {
  constructor(private readonly d: { ledger: LedgerReader; plant: PlantReader; drafts: DraftReader; periods: PeriodReader; writer: PeriodWriter; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string; month: string }): Promise<void> {
    must(input.who, "close");
    const [events, plant, drafts, periods] = await Promise.all([
      this.d.ledger.forOrg(input.who.orgId),
      this.d.plant.forOrg(input.who.orgId),
      this.d.drafts.forOrg(input.who.orgId),
      this.d.periods.forOrg(input.who.orgId),
    ]);
    const now = this.d.clock.now();
    const { reasons, reports } = closeBlockers({ events, names: holderNames(plant), drafts, periods, facilityId: input.facilityId, month: input.month, now });
    if (reasons.length) throw new CannotClose(reasons);
    await this.d.writer.close(input.who.orgId, input.facilityId, input.month, input.who.name, now, { mapping: MAPPING, reports, fields: packetFields(reports), closedBy: input.who.name, closedAt: now.toISOString() });
  }
}

/** Records the Pay.gov confirmation number once a person has filed. */
export class MarkFiled {
  constructor(private readonly d: { periods: PeriodReader; writer: PeriodWriter; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string; month: string; confirmation: string }): Promise<void> {
    must(input.who, "close");
    const periods = await this.d.periods.forOrg(input.who.orgId);
    if (statusOf(periods, input.facilityId, input.month) !== "closed") throw new CannotClose(["Close the month before marking it filed."]);
    const c = cleanConfirmation(input.confirmation);
    if (c.length < 4) throw new CannotClose(["Enter the confirmation number Pay.gov gave you."]);
    await this.d.writer.markFiled(input.who.orgId, input.facilityId, input.month, c, this.d.clock.now());
  }
}
