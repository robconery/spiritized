import { isLocked, statusOf } from "../close/model";
import type { PeriodReader } from "../close/queries";
import { type LedgerEvent, type NewEvent, NotYours, PeriodClosed, monthLabel, monthOf, reversalOf } from "../ledger/model";
import type { EventLog } from "../ledger/ports";
import type { LedgerReader } from "../ledger/queries";
import type { PlantReader } from "../plant/queries";
import type { Clock, IdGen } from "../shared/ports";
import { type Role, must } from "../tenancy/model";
import { InvalidEntry } from "../ledger/model";

/** Who is acting, resolved on the server from the session and the membership. */
/** Who is acting. `readOnly` is set when their company has no active plan (D-038). */
export type Actor = { orgId: string; userId: string; name: string; role: Role; readOnly?: boolean };

/** Posts events a person logged. Refuses events dated in a closed month or at another company's facility. */
export class RecordEntry {
  constructor(private readonly d: { log: EventLog; periods: PeriodReader; plant: PlantReader; clock: Clock }) {}

  async execute(input: { who: Actor; events: NewEvent[]; actor?: "person" | "import"; draftId?: string }): Promise<void> {
    must(input.who, "log");
    if (!input.events.length) return;
    const [periods, plant] = await Promise.all([this.d.periods.forOrg(input.who.orgId), this.d.plant.forOrg(input.who.orgId)]);
    const facilities = new Set(plant.facilities.map((f) => f.id));
    for (const e of input.events) {
      if (!facilities.has(e.facilityId)) throw new InvalidEntry("That facility isn't part of this company.");
      if (isLocked(statusOf(periods, e.facilityId, monthOf(e.happenedAt))))
        throw new PeriodClosed(`${monthLabel(monthOf(e.happenedAt))} is closed. Date the entry in the open month; it posts as a prior-period adjustment.`);
    }
    const now = this.d.clock.now();
    const rows: LedgerEvent[] = input.events.map((e) => ({
      ...e,
      orgId: input.who.orgId,
      recordedAt: now,
      recordedBy: input.who.name,
      actor: input.actor ?? "person",
      draftId: input.draftId ?? e.draftId ?? null,
    }));
    await this.d.log.append(rows);
  }
}

/** Undoes an entry with a reversal. The author can undo their own; owners and back office can undo any. */
export class ReverseEntry {
  constructor(private readonly d: { log: EventLog; ledger: LedgerReader; periods: PeriodReader; ids: IdGen; clock: Clock }) {}

  async execute(input: { who: Actor; eventId: string }): Promise<string> {
    must(input.who, "log");
    const events = await this.d.ledger.forOrg(input.who.orgId);
    const original = events.find((e) => e.id === input.eventId);
    if (!original) throw new InvalidEntry("That entry wasn't found.");
    if (events.some((e) => e.reverses === original.id)) throw new InvalidEntry("That entry is already reversed.");
    if (input.who.role === "staff" && original.recordedBy !== input.who.name) throw new NotYours("Only the person who logged it, or the back office, can undo it.");
    const now = this.d.clock.now();
    const periods = await this.d.periods.forOrg(input.who.orgId);
    // The reversal is dated with the original when that month is open, otherwise today (a prior-period adjustment).
    const at = isLocked(statusOf(periods, original.facilityId, monthOf(original.happenedAt))) ? now : original.happenedAt;
    if (isLocked(statusOf(periods, original.facilityId, monthOf(at)))) throw new PeriodClosed("This month is closed.");
    const rev = reversalOf(original, this.d.ids.next(), at);
    await this.d.log.append([{ ...rev, orgId: input.who.orgId, recordedAt: now, recordedBy: input.who.name, actor: "person", draftId: null }]);
    return rev.id;
  }
}
