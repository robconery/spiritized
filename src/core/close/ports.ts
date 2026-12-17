import type { Period } from "./model";

/** Moves a month through ready, closed and filed. */
export interface PeriodWriter {
  markReady(p: Period): Promise<void>;
  close(orgId: string, facilityId: string, month: string, by: string, at: Date, packet: unknown): Promise<void>;
  markFiled(orgId: string, facilityId: string, month: string, confirmation: string, at: Date): Promise<void>;
}
