import type { RawRecords } from "./model";

/** Every stored record of one company, whatever its kind. Leaves out secrets: sign-ins, keys and tokens. */
export interface RecordsReader {
  allOf(orgId: string): Promise<RawRecords>;
}
