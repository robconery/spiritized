import type { Period } from "./model";

/** Every month a company has marked ready, closed or filed. */
export interface PeriodReader {
  forOrg(orgId: string): Promise<Period[]>;
}
