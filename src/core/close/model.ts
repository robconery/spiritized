/** The month close: one TTB month per facility. */
export type PeriodStatus = "open" | "ready" | "closed" | "filed";
export type Period = {
  id: string;
  orgId: string;
  facilityId: string;
  month: string;
  status: Exclude<PeriodStatus, "open">;
  readyAt: Date | null;
  closedAt: Date | null;
  closedBy: string | null;
  packet: unknown;
  filedAt: Date | null;
  confirmation: string | null;
};

export class CannotClose extends Error {
  constructor(public readonly reasons: string[]) {
    super(`The month can't close yet: ${reasons.join(" ")}`);
  }
}

/** The status of a facility's month: open until marked ready, closed or filed. */
export function statusOf(periods: Period[], facilityId: string, month: string): PeriodStatus {
  return periods.find((p) => p.facilityId === facilityId && p.month === month)?.status ?? "open";
}

export const isLocked = (s: PeriodStatus) => s === "closed" || s === "filed";

export function cleanConfirmation(c: string): string {
  return c.trim().replace(/\s+/g, "");
}
