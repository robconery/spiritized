import type { Actor, RecordEntry, ReverseEntry } from "../floor/commands";
import { InvalidEntry, barrelStates, monthOf, nextMonth, reversedIds } from "../ledger/model";
import type { LedgerReader } from "../ledger/queries";
import type { PlantWriter } from "../plant/ports";
import type { PlantReader } from "../plant/queries";
import { monthReports } from "../reports/model";
import type { Clock, IdGen } from "../shared/ports";
import { must } from "../tenancy/model";
import {
  type FileKind,
  type FilePurpose,
  type ImportFile,
  type Migration,
  NotReadyToSwitch,
  type TransactionType,
  cleanFiled,
  cleanMapping,
  cleanMonth,
  compare,
  guessKind,
  guessMapping,
  openingChecks,
  planFile,
  replay,
  resultOf,
  toTable,
  untyped,
} from "./model";
import type { ImportFileWriter, MigrationWriter, SheetReader } from "./ports";
import type { ImportFiles, MigrationReader } from "./queries";

const MAX_BYTES = 5_000_000;
/** One database row holds up to 2 MB. */
const MAX_STORED = 1_500_000;

/** Starts a facility's move: which system it leaves and the last month filed from it. */
export class StartMigration {
  constructor(private readonly d: { migrations: MigrationReader; writer: MigrationWriter; plant: PlantReader; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string; oldSystem: string; filedMonth: string }): Promise<void> {
    must(input.who, "approve");
    const plant = await this.d.plant.forOrg(input.who.orgId);
    if (!plant.facilities.some((f) => f.id === input.facilityId)) throw new InvalidEntry("Pick one of your facilities.");
    const filedMonth = cleanMonth(input.filedMonth);
    if (filedMonth >= monthOf(this.d.clock.now())) throw new InvalidEntry("Pick a month that has ended and was filed.");
    const now = await this.d.migrations.forFacility(input.who.orgId, input.facilityId);
    if (now?.switchedAt) throw new InvalidEntry("This facility has already switched.");
    const sameMonth = now?.filedMonth === filedMonth;
    await this.d.writer.keep({
      orgId: input.who.orgId,
      facilityId: input.facilityId,
      oldSystem: input.oldSystem.trim().slice(0, 80) || "Our old system",
      filedMonth,
      filed: sameMonth ? now.filed : {},
      causes: sameMonth ? now.causes : {},
      oldReadOnlyAt: now?.oldReadOnlyAt ?? null,
      oldReadOnlyBy: now?.oldReadOnlyBy ?? null,
      switchedAt: null,
      switchedBy: null,
    });
  }
}

/** Reads an uploaded spreadsheet and keeps it with a first guess at its columns. Posts nothing. Resolves with the file's id. */
export class UploadImport {
  constructor(private readonly d: { sheets: SheetReader; files: ImportFileWriter; migrations: MigrationReader; ids: IdGen; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string; purpose: FilePurpose; name: string; bytes: ArrayBuffer }): Promise<string> {
    must(input.who, "approve");
    if (!input.bytes.byteLength) throw new InvalidEntry("Pick a file, or paste the rows.");
    if (input.bytes.byteLength > MAX_BYTES) throw new InvalidEntry("That file is over 5 MB. Save only the sheet with the records and try again.");
    const m = await this.d.migrations.forFacility(input.who.orgId, input.facilityId);
    if (!m) throw new InvalidEntry("Say which month you filed last first.");
    const table = toTable(await this.d.sheets.rowsOf({ name: input.name, bytes: input.bytes }));
    if (JSON.stringify(table).length > MAX_STORED) throw new InvalidEntry("That sheet holds too much text. Delete the columns you don't need and try again.");
    const kind = guessKind(table.headers);
    const id = this.d.ids.next();
    await this.d.files.add({
      id,
      orgId: input.who.orgId,
      facilityId: input.facilityId,
      purpose: input.purpose,
      month: input.purpose === "replay" ? m.filedMonth : nextMonth(m.filedMonth),
      name: input.name.slice(0, 120),
      kind,
      table,
      mapping: guessMapping(kind, table.headers),
      types: {},
      fixes: {},
      uploadedBy: input.who.name,
      uploadedAt: this.d.clock.now(),
      postedAt: null,
      postedBy: null,
    });
    return id;
  }
}

async function openForChange(files: ImportFiles, who: Actor, id: string): Promise<ImportFile> {
  must(who, "approve");
  const file = await files.open(who.orgId, id);
  if (!file) throw new InvalidEntry("That file wasn't found.");
  if (file.postedAt) throw new InvalidEntry("This file is already in the ledger. Undo the import to change it.");
  return file;
}

/** Sets what a file holds, which column is which, and what the old system's words mean. */
export class MapImport {
  constructor(private readonly d: { files: ImportFiles; writer: ImportFileWriter }) {}

  async execute(input: { who: Actor; id: string; kind: FileKind; columns: Record<string, string>; types: Record<string, TransactionType> }): Promise<void> {
    const file = await openForChange(this.d.files, input.who, input.id);
    // A new kind starts from a fresh guess; the columns on the form belonged to the old kind.
    const mapping = input.kind === file.kind ? cleanMapping(input.kind, input.columns, file.table.headers.length) : guessMapping(input.kind, file.table.headers);
    await this.d.writer.decide(input.who.orgId, file.id, { kind: input.kind, mapping, types: input.types });
  }
}

/** Fixes one row, or leaves it out. */
export class FixImportRow {
  constructor(private readonly d: { files: ImportFiles; writer: ImportFileWriter }) {}

  async execute(input: { who: Actor; id: string; row: number; skip: boolean; values: Record<string, string> }): Promise<void> {
    const file = await openForChange(this.d.files, input.who, input.id);
    if (!Number.isInteger(input.row) || input.row < 1 || input.row > file.table.rows.length) throw new InvalidEntry("That row isn't in the file.");
    const fixes = { ...file.fixes, [String(input.row)]: { skip: input.skip, values: { ...file.fixes[String(input.row)]?.values, ...input.values } } };
    await this.d.writer.decide(input.who.orgId, file.id, { fixes });
  }
}

/** Throws a file away. Only one that isn't in the ledger. */
export class RemoveImport {
  constructor(private readonly d: { files: ImportFiles; writer: ImportFileWriter }) {}

  async execute(input: { who: Actor; id: string }): Promise<void> {
    const file = await openForChange(this.d.files, input.who, input.id);
    await this.d.writer.remove(input.who.orgId, file.id);
  }
}

/** Posts the ready rows of an opening-balance file. Rows in conflict or unmatched have to be fixed or left out first. */
export class PostImport {
  constructor(private readonly d: { files: ImportFiles; writer: ImportFileWriter; ledger: LedgerReader; plant: PlantReader; plantWriter: PlantWriter; record: RecordEntry; clock: Clock }) {}

  async execute(input: { who: Actor; id: string }): Promise<void> {
    const { who } = input;
    const file = await openForChange(this.d.files, who, input.id);
    if (file.purpose !== "opening") throw new InvalidEntry("Files for the comparison never go in the ledger.");
    if (file.kind === "transactions") throw new InvalidEntry("Opening balances come from a barrel list or a tank and bottle list.");
    const [events, plant] = await Promise.all([this.d.ledger.forOrg(who.orgId), this.d.plant.forOrg(who.orgId)]);
    const now = this.d.clock.now();
    // An import that stopped halfway picks up where it left off: its own entries don't count as a conflict.
    const others = events.filter((e) => e.data?.importId !== file.id);
    const rows = planFile(file, { orgId: who.orgId, facilityId: file.facilityId, month: file.month, vessels: plant.vessels.filter((v) => v.facilityId === file.facilityId), skus: plant.skus, barrels: barrelStates(plant.barrels, others, now), events: others });
    const waiting = rows.filter((r) => r.state === "conflict" || r.state === "unmatched");
    if (waiting.length) throw new InvalidEntry(`${waiting.length} row${waiting.length === 1 ? "" : "s"} still need a fix, or leave ${waiting.length === 1 ? "it" : "them"} out.`);
    const ready = rows.filter((r) => r.state === "ready");
    if (!ready.length) throw new InvalidEntry("No rows are ready to post.");
    await this.d.plantWriter.addBarrels(ready.flatMap((r) => (r.barrel ? [r.barrel] : [])));
    await this.d.record.execute({ who, events: ready.flatMap((r) => r.events), actor: "import" });
    await this.d.writer.decide(who.orgId, file.id, { postedAt: now, postedBy: who.name });
  }
}

/** Takes a posted import back out: every entry it made is reversed, and the file can be changed again. */
export class UndoImport {
  constructor(private readonly d: { files: ImportFiles; writer: ImportFileWriter; ledger: LedgerReader; reverse: ReverseEntry; ids: IdGen; clock: Clock }) {}

  async execute(input: { who: Actor; id: string }): Promise<string> {
    must(input.who, "approve");
    const file = await this.d.files.open(input.who.orgId, input.id);
    if (!file?.postedAt) throw new InvalidEntry("That import isn't in the ledger.");
    const events = await this.d.ledger.forOrg(input.who.orgId);
    const undone = reversedIds(events);
    for (const e of events.filter((x) => x.data?.importId === file.id && x.type !== "reversal" && !undone.has(x.id))) await this.d.reverse.execute({ who: input.who, eventId: e.id });
    // Entry ids are made from the file's id and are used once, so the same rows come back as a new file.
    const id = this.d.ids.next();
    await this.d.writer.add({ ...file, id, uploadedAt: this.d.clock.now(), uploadedBy: input.who.name, postedAt: null, postedBy: null });
    await this.d.writer.remove(input.who.orgId, file.id);
    return id;
  }
}

/** Keeps the numbers from the filed reports, and the causes a person wrote for differences. */
export class SaveFiled {
  constructor(private readonly d: { migrations: MigrationReader; writer: MigrationWriter }) {}

  async execute(input: { who: Actor; facilityId: string; filed?: Record<string, string>; causes?: Record<string, string> }): Promise<void> {
    must(input.who, "approve");
    const m = await this.d.migrations.forFacility(input.who.orgId, input.facilityId);
    if (!m) throw new InvalidEntry("Say which month you filed last first.");
    // Clearing a cause takes it away again.
    const causes = Object.fromEntries(Object.entries({ ...m.causes, ...input.causes }).map(([k, v]) => [k, v.trim().slice(0, 500)]).filter(([, v]) => v));
    await this.d.writer.keep({ ...m, filed: input.filed ? cleanFiled(input.filed) : m.filed, causes });
  }
}

/** Notes that the old system only gets read from now on. */
export class MarkOldReadOnly {
  constructor(private readonly d: { migrations: MigrationReader; writer: MigrationWriter; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string; readOnly: boolean }): Promise<void> {
    must(input.who, "approve");
    const m = await this.d.migrations.forFacility(input.who.orgId, input.facilityId);
    if (!m) throw new InvalidEntry("Say which month you filed last first.");
    await this.d.writer.keep({ ...m, oldReadOnlyAt: input.readOnly ? this.d.clock.now() : null, oldReadOnlyBy: input.readOnly ? input.who.name : null });
  }
}

/**
 * Finishes the switch at a month boundary: the filed month is reproduced with every difference
 * explained, the opening balances match what was filed, and the old system is read-only.
 */
export class FinishSwitch {
  constructor(private readonly d: { migrations: MigrationReader; writer: MigrationWriter; files: ImportFiles; ledger: LedgerReader; plant: PlantReader; clock: Clock }) {}

  async execute(input: { who: Actor; facilityId: string }): Promise<void> {
    must(input.who, "approve");
    const { orgId } = input.who;
    const m: Migration | null = await this.d.migrations.forFacility(orgId, input.facilityId);
    if (!m) throw new InvalidEntry("Say which month you filed last first.");
    const [files, plant, events] = await Promise.all([this.d.files.forMonth(orgId, input.facilityId, "replay", m.filedMonth), this.d.plant.forOrg(orgId), this.d.ledger.forOrg(orgId)]);
    const r = replay({ orgId, facilityId: input.facilityId, month: m.filedMonth, vessels: plant.vessels.filter((v) => v.facilityId === input.facilityId), skus: plant.skus, files });
    const checks = compare(m.filed, r, m.causes);
    const result = resultOf(checks);
    const reasons: string[] = [];
    if (!result.total) reasons.push("Type in the filed reports first.");
    else if (result.open) reasons.push(`${result.open} line${result.open === 1 ? " differs" : "s differ"} from the filed reports without a cause.`);
    const gaps = untyped(m.filed, r).length;
    if (result.total && gaps) reasons.push(`${gaps} line${gaps === 1 ? " has" : "s have"} a number in the rebuilt month and nothing typed from the filed reports. Type 0 for an empty box.`);
    const first = nextMonth(m.filedMonth);
    const off = openingChecks(m.filed, monthReports(events, input.facilityId, first), checks).filter((c) => !c.matches);
    if (off.length) reasons.push(`Opening balances don't match what was filed: ${off.map((c) => c.label.toLowerCase()).join(", ")}.`);
    if (!m.oldReadOnlyAt) reasons.push(`Set ${m.oldSystem} to read-only first.`);
    if (reasons.length) throw new NotReadyToSwitch(reasons);
    await this.d.writer.keep({ ...m, switchedAt: this.d.clock.now(), switchedBy: input.who.name });
  }
}
