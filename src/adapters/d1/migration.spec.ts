import { beforeEach, describe, expect, it } from "vitest";
import { type Actor, RecordEntry, ReverseEntry } from "../../core/floor/commands";
import { barrelStates } from "../../core/ledger/model";
import { FinishSwitch, FixImportRow, MarkOldReadOnly, PostImport, SaveFiled, StartMigration, UndoImport, UploadImport } from "../../core/migration/commands";
import { NotReadyToSwitch } from "../../core/migration/model";
import { FixedClock } from "../../core/testing/fakes";
import { SpreadsheetReader } from "../system/spreadsheet";
import { D1EventLog, D1LedgerReader, D1PeriodReader, D1PlantReader, D1PlantWriter } from "./distillery";
import { D1ImportFileWriter, D1ImportFiles, D1MigrationReader, D1MigrationWriter } from "./migration";
import { testDb } from "./testing/sqlite";

const who: Actor = { orgId: "o1", userId: "u1", name: "Vindi", role: "bookkeeper" };
const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
const clock = new FixedClock(new Date("2026-12-25T12:00:00Z"));
const SHEET = "Barrel,Spirit,Fill Date,WG,Proof\nB-1,Bourbon,3/9/2024,50,120\nB-2,Rye,,50,120";

function setup() {
  const t = testDb();
  for (const o of ["o1", "o2"]) {
    t.sqlite.exec(`insert into org (id, name, owner_id, created_at) values ('${o}', '${o}', 'u1', 0)`);
    t.sqlite.exec(`insert into facility (id, org_id, name, kind, created_at) values ('f-${o}', '${o}', 'Still house', 'dsp', 0)`);
  }
  let n = 0;
  const ids = { next: () => `id${++n}` };
  const [files, writer, migrations, keeper] = [new D1ImportFiles(t.db), new D1ImportFileWriter(t.db), new D1MigrationReader(t.db), new D1MigrationWriter(t.db)];
  const [log, ledger, periods, plant] = [new D1EventLog(t.db), new D1LedgerReader(t.db), new D1PeriodReader(t.db), new D1PlantReader(t.db)];
  const record = new RecordEntry({ log, periods, plant, clock });
  const reverse = new ReverseEntry({ log, ledger, periods, ids, clock });
  return {
    files, ledger, plant, migrations,
    start: new StartMigration({ migrations, writer: keeper, plant, clock }),
    upload: new UploadImport({ sheets: new SpreadsheetReader(), files: writer, migrations, ids, clock }),
    fix: new FixImportRow({ files, writer }),
    post: new PostImport({ files, writer, ledger, plant, plantWriter: new D1PlantWriter(t.db), record, clock }),
    undo: new UndoImport({ files, writer, ledger, reverse, ids, clock }),
    save: new SaveFiled({ migrations, writer: keeper }),
    old: new MarkOldReadOnly({ migrations, writer: keeper, clock }),
    finish: new FinishSwitch({ migrations, writer: keeper, files, ledger, plant, clock }),
  };
}

describe("bringing barrels in from a spreadsheet", () => {
  let s: ReturnType<typeof setup>;
  let id: string;
  const barrels = async () => barrelStates((await s.plant.forOrg("o1")).barrels, await s.ledger.forOrg("o1"), clock.now());
  beforeEach(async () => {
    s = setup();
    await s.start.execute({ who, facilityId: "f-o1", oldSystem: "Ekos", filedMonth: "2026-11" });
    id = await s.upload.execute({ who, facilityId: "f-o1", purpose: "opening", name: "barrels.csv", bytes: bytes(SHEET) });
  });

  it("then nothing posts while a row needs a fix", async () => {
    await expect(s.post.execute({ who, id })).rejects.toThrow("1 row still need");
  });
  it("then another company can't open the file", async () => {
    expect(await s.files.open("o2", id)).toBeNull();
  });
  it("then the floor can't post it", async () => {
    await expect(s.post.execute({ who: { ...who, role: "staff" }, id })).rejects.toThrow(/role/);
  });

  describe("given the row is fixed and the file is posted", () => {
    beforeEach(async () => {
      await s.fix.execute({ who, id, row: 2, skip: false, values: { filledOn: "2025-01-15" } });
      await s.post.execute({ who, id });
    });
    it("then both barrels are aging with their proof gallons", async () => {
      expect((await barrels()).map((b) => [b.number, b.status, b.proofGallons])).toEqual([["B-1", "aging", 60], ["B-2", "aging", 60]]);
    });
    it("then posting it again is refused", async () => {
      await expect(s.post.execute({ who, id })).rejects.toThrow(/already in the ledger/);
    });
    it("then undoing empties the barrels and keeps the entries", async () => {
      await s.undo.execute({ who, id });
      expect([(await barrels()).map((b) => b.status), (await s.ledger.forOrg("o1")).length]).toEqual([["empty", "empty"], 4]);
    });
    it("then the same rows can be posted after an undo", async () => {
      const again = await s.undo.execute({ who, id });
      await s.post.execute({ who, id: again });
      expect((await barrels()).map((b) => b.proofGallons)).toEqual([60, 60]);
    });
    it("then the switch waits for the comparison and the old system", async () => {
      const err = await s.finish.execute({ who, facilityId: "f-o1" }).catch((e: unknown) => e);
      expect((err as NotReadyToSwitch).reasons).toHaveLength(3);
    });
    it("then the switch finishes once everything checks out", async () => {
      const month = await s.upload.execute({ who, facilityId: "f-o1", purpose: "replay", name: "barrels.csv", bytes: bytes(SHEET.replace("Rye,,", "Rye,1/15/2025,")) });
      await s.save.execute({ who, facilityId: "f-o1", filed: { "5110.11|I|1": "120", "5110.11|I|23": "120.00", "5110.28|I|25": "0", "5110.28|II|46": "0" } });
      await s.old.execute({ who, facilityId: "f-o1", readOnly: true });
      await s.finish.execute({ who, facilityId: "f-o1" });
      expect([month !== "", (await s.migrations.forFacility("o1", "f-o1"))?.switchedBy]).toEqual([true, "Vindi"]);
    });
  });
});

describe("reading an Excel workbook", () => {
  const xlsx = "UEsDBBQAAAAIAJhtmV3HHBc8CgAAAAgAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbLMJqSxILda3AwBQSwMEFAAAAAgAmG2ZXZBn0c9SAAAAlwAAABQAAAB4bC9zaGFyZWRTdHJpbmdzLnhtbLMpLi6xsynOtLMpsXNKLCpKzVFQttEHCumDxCDiwQWZRZkl6KJumTk5Ci6JJamoEkUguaDKVAWIcBFURC0xt8BaITcxpwQujmRWuDvCEH2QiwBQSwMEFAAAAAgAmG2ZXZT5U26FAAAARgEAABgAAAB4bC93b3Jrc2hlZXRzL3NoZWV0MS54bWxdkNEKgzAMRX9F8gFLGxX2kAa2uQ8REQZ7ENqiv79u1S42L005cO8hvC3+HV7zHIV/zzDGUdgvW+MdWBCevsvNQhMdhPRfxTCuwjjt7K6ZPbOHZnRmT826wjB1FwEqApQj7LUqJxXSVuWJBQddLuiNqcQHAjxccnxPl9boqbVQ3Qj/p/sAUEsBAhQDFAAAAAgAmG2ZXcccFzwKAAAACAAAABMAAAAAAAAAAAAAAIABAAAAAFtDb250ZW50X1R5cGVzXS54bWxQSwECFAMUAAAACACYbZldkGfRz1IAAACXAAAAFAAAAAAAAAAAAAAAgAE7AAAAeGwvc2hhcmVkU3RyaW5ncy54bWxQSwECFAMUAAAACACYbZldlPlTboUAAABGAQAAGAAAAAAAAAAAAAAAgAG/AAAAeGwvd29ya3NoZWV0cy9zaGVldDEueG1sUEsFBgAAAAADAAMAyQAAAHoBAAAAAA==";
  it("then cells land in their columns, with dates as Excel day numbers", async () => {
    const raw = Uint8Array.from(atob(xlsx), (c) => c.charCodeAt(0));
    expect(await new SpreadsheetReader().rowsOf({ name: "b.xlsx", bytes: raw.buffer })).toEqual([["Barrel #", "Spirit", "Fill Date", "", "WG"], ["218", "Rye & malt", "45000", "", "52.3"]]);
  });
  it("then a PDF is refused with what to do", async () => {
    await expect(new SpreadsheetReader().rowsOf({ name: "b.pdf", bytes: bytes("%PDF-1.7") })).rejects.toThrow(/PDF/);
  });
});
