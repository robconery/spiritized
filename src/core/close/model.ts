import { exceptions, type LedgerEvent, monthLabel, monthOf, monthStart, nextMonth } from "../ledger/model";
import { reportsWithFlags, type MonthReports } from "../reports/model";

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

/** The reports a closed month was closed with, when they were kept on the current form lines. A later change to the mapping never changes them. */
export function closedReports(p: Period | undefined): MonthReports | null {
  const packet = p?.packet as { mapping?: unknown; reports?: MonthReports } | null | undefined;
  return p && isLocked(p.status) && packet?.mapping && packet.reports ? packet.reports : null;
}

export const isLocked = (s: PeriodStatus) => s === "closed" || s === "filed";

export function cleanConfirmation(c: string): string {
  return c.trim().replace(/\s+/g, "");
}

/** What still stands between a facility's month and closing it. Empty means it can close. */
export function closeBlockers(input: {
  events: LedgerEvent[];
  names: Map<string, string>;
  drafts: { status: string; agent: string; facilityId: string; month: string }[];
  periods: Period[];
  facilityId: string;
  month: string;
  now: Date;
}): { reasons: string[]; reports: MonthReports } {
  const { events, periods, facilityId, month } = input;
  const reasons: string[] = [];
  const status = statusOf(periods, facilityId, month);
  if (isLocked(status)) reasons.push(`${monthLabel(month)} is already closed.`);
  if (month >= monthOf(input.now)) reasons.push(`${monthLabel(month)} hasn't ended.`);
  const earlierOpen = [...new Set(events.filter((e) => e.facilityId === facilityId).map((e) => monthOf(e.happenedAt)))]
    .filter((m) => m < month && !isLocked(statusOf(periods, facilityId, m)))
    .sort();
  if (earlierOpen.length) reasons.push(`Close ${monthLabel(earlierOpen[0])} first.`);
  const pending = input.drafts.filter((x) => x.status === "pending" && x.agent !== "close" && x.facilityId === facilityId && x.month <= month);
  if (pending.length) reasons.push(`${pending.length} agent draft${pending.length === 1 ? " is" : "s are"} waiting for a decision.`);
  const end = monthStart(nextMonth(month));
  for (const x of exceptions(events.filter((e) => e.facilityId === facilityId && e.happenedAt < end), input.names)) reasons.push(x.message);
  const reports = reportsWithFlags(events, facilityId, month);
  for (const r of reports.reports) if (!r.balanced) reasons.push(`${r.id} doesn't balance.`);
  return { reasons, reports };
}
