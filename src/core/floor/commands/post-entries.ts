import { type LedgerEvent, InvalidEntry, NotYours, PeriodClosed } from "../../ledger/model";
import type { EventLog } from "../../ledger/ports";
import type { LedgerReader } from "../../ledger/queries";
import type { PeriodReader } from "../../close/queries";
import type { Batch } from "../../plant/model";
import type { BatchLog } from "../../plant/ports";
import type { PlantReader } from "../../plant/queries";
import type { Clock, Logger } from "../../shared/ports";
import { must } from "../../tenancy/model";
import type { Actor } from "../commands";
import { type FloorBook, type FloorEntry, checkPostable, entryIdOf, postingFor } from "../model/entries";
import type { EntryReceipts } from "../ports";

/**
 * Posts floor entries, one or hundreds, in the order they were made. An entry already in the
 * ledger is confirmed and left alone, so sending a batch again is safe. One refused entry
 * doesn't hold up the rest. What happened to each goes to `receipts`, after the write.
 */
export class PostFloorEntries {
  constructor(private readonly d: { log: EventLog; batches: BatchLog; ledger: LedgerReader; periods: PeriodReader; plant: PlantReader; clock: Clock; logger: Logger }) {}

  async execute(input: { who: Actor; entries: FloorEntry[]; receipts: EntryReceipts }): Promise<void> {
    const { who, receipts } = input;
    must(who, "log");
    const [events, periods, plant] = await Promise.all([this.d.ledger.forOrg(who.orgId), this.d.periods.forOrg(who.orgId), this.d.plant.forOrg(who.orgId)]);
    const now = this.d.clock.now();
    const book: FloorBook = { events: [...events], plant: { ...plant, batches: [...plant.batches] }, periods, now };
    const recorded = new Set(events.map((e) => entryIdOf(e.id)));
    const batches: Batch[] = [];
    const rows: LedgerEvent[] = [];
    const posted: string[] = [];
    for (const entry of input.entries) {
      if (recorded.has(entry.id)) {
        posted.push(entry.id);
        continue;
      }
      try {
        if (entry.orgId !== who.orgId) throw new InvalidEntry("This entry belongs to another company.");
        const p = postingFor(entry, who, book);
        checkPostable(p.events, plant, periods);
        const mine = p.events.map((e) => ({ ...e, orgId: who.orgId, recordedAt: now, recordedBy: who.name, actor: "person" as const, draftId: null }));
        rows.push(...mine);
        book.events.push(...mine);
        // A try that stopped halfway can leave the batch without its ledger entry; that batch is kept as it is.
        if (p.batch && !book.plant.batches.some((b) => b.id === p.batch?.id)) {
          batches.push(p.batch);
          book.plant.batches.unshift(p.batch);
        }
        recorded.add(entry.id);
        posted.push(entry.id);
      } catch (err) {
        if (err instanceof InvalidEntry || err instanceof PeriodClosed || err instanceof NotYours) receipts.refused(entry.id, err.message);
        else {
          this.d.logger.error("[floor] an entry failed", { kind: entry.kind, error: String(err) });
          receipts.refused(entry.id, "Something went wrong on our side with this entry. Try again, or tell us about it.");
        }
      }
    }
    if (batches.length) await this.d.batches.start(batches);
    if (rows.length) await this.d.log.append(rows);
    for (const id of posted) receipts.posted(id);
  }
}
