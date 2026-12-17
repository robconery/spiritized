import type { SampleCompany } from "./model";

/** Writes a whole sample company in one go. */
export interface SampleWriter {
  seed(c: SampleCompany): Promise<void>;
}
