import { and, desc, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { FileSummary, ImportFile, Migration } from "../../core/migration/model";
import type { ImportFileWriter, MigrationWriter } from "../../core/migration/ports";
import type { ImportFiles, MigrationReader } from "../../core/migration/queries";
import { importFile, migration } from "../../db/schema";

type Db = DrizzleD1Database;

const toFile = (row: typeof importFile.$inferSelect): ImportFile => {
  const file: Partial<typeof row> = { ...row };
  delete file.rowCount;
  return file as ImportFile;
};

/** Query: uploaded files. The list leaves the rows out; they can be large. */
export class D1ImportFiles implements ImportFiles {
  constructor(private readonly db: Db) {}
  async forFacility(orgId: string, facilityId: string) {
    const rows = await this.db
      .select({
        id: importFile.id, orgId: importFile.orgId, facilityId: importFile.facilityId, purpose: importFile.purpose, month: importFile.month, name: importFile.name, kind: importFile.kind,
        uploadedBy: importFile.uploadedBy, uploadedAt: importFile.uploadedAt, postedAt: importFile.postedAt, postedBy: importFile.postedBy, rows: importFile.rowCount,
      })
      .from(importFile)
      .where(and(eq(importFile.orgId, orgId), eq(importFile.facilityId, facilityId)))
      .orderBy(desc(importFile.uploadedAt));
    return rows as FileSummary[];
  }
  async open(orgId: string, id: string) {
    const [row] = await this.db.select().from(importFile).where(and(eq(importFile.orgId, orgId), eq(importFile.id, id))).limit(1);
    return row ? toFile(row) : null;
  }
  async forMonth(orgId: string, facilityId: string, purpose: ImportFile["purpose"], month: string) {
    const rows = await this.db
      .select()
      .from(importFile)
      .where(and(eq(importFile.orgId, orgId), eq(importFile.facilityId, facilityId), eq(importFile.purpose, purpose), eq(importFile.month, month)))
      .orderBy(importFile.uploadedAt);
    return rows.map(toFile);
  }
}

/** Writes: uploaded files and the decisions about their rows. */
export class D1ImportFileWriter implements ImportFileWriter {
  constructor(private readonly db: Db) {}
  async add(file: ImportFile) {
    await this.db.insert(importFile).values({ ...file, rowCount: file.table.rows.length, mapping: file.mapping as Record<string, number> });
  }
  async decide(orgId: string, id: string, change: Parameters<ImportFileWriter["decide"]>[2]) {
    await this.db
      .update(importFile)
      .set({ ...change, mapping: change.mapping as Record<string, number> | undefined })
      .where(and(eq(importFile.orgId, orgId), eq(importFile.id, id)));
  }
  async remove(orgId: string, id: string) {
    await this.db.delete(importFile).where(and(eq(importFile.orgId, orgId), eq(importFile.id, id)));
  }
}

/** Query: a facility's move. */
export class D1MigrationReader implements MigrationReader {
  constructor(private readonly db: Db) {}
  async forFacility(orgId: string, facilityId: string) {
    const [row] = await this.db.select().from(migration).where(and(eq(migration.orgId, orgId), eq(migration.facilityId, facilityId))).limit(1);
    return (row as Migration | undefined) ?? null;
  }
}

/** Writes: a facility's move, one row each. */
export class D1MigrationWriter implements MigrationWriter {
  constructor(private readonly db: Db) {}
  async keep(m: Migration) {
    await this.db.insert(migration).values(m).onConflictDoUpdate({ target: [migration.orgId, migration.facilityId], set: m });
  }
}
