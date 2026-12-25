import type { FileSummary, ImportFile, Migration } from "./model";

/** Uploaded files, for lists and for planning. */
export interface ImportFiles {
  forFacility(orgId: string, facilityId: string): Promise<FileSummary[]>;
  /** The whole file, or null when it isn't this company's. */
  open(orgId: string, id: string): Promise<ImportFile | null>;
  /** Every file for one purpose and month, with rows. */
  forMonth(orgId: string, facilityId: string, purpose: ImportFile["purpose"], month: string): Promise<ImportFile[]>;
}

/** A facility's move from its old system, or null when none was started. */
export interface MigrationReader {
  forFacility(orgId: string, facilityId: string): Promise<Migration | null>;
}
