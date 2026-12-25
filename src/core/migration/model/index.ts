/** Moving a distillery from its old system: import, proof against the last filed month, and the switch. */
import { InvalidEntry } from "../../ledger/model";
import type { ReportId } from "../../reports/model";
import type { Fixes, TransactionType } from "./plan";
import type { Filed } from "./replay";
import { FIELDS, type Field, type FileKind, KIND_FIELDS, type Mapping, type Table } from "./table";

export * from "./plan";
export * from "./replay";
export * from "./table";

/** What a file is for: proving the last filed month, or the opening balances of the first month here. */
export type FilePurpose = "replay" | "opening";

export type ImportFile = {
  id: string;
  orgId: string;
  facilityId: string;
  purpose: FilePurpose;
  /** The filed month for a replay; the first month here for opening balances. */
  month: string;
  name: string;
  kind: FileKind;
  table: Table;
  mapping: Mapping;
  types: Record<string, TransactionType>;
  fixes: Fixes;
  uploadedBy: string;
  uploadedAt: Date;
  /** When its ready rows were posted to the ledger. Replay files never are. */
  postedAt: Date | null;
  postedBy: string | null;
};

/** A file as the list shows it, without its rows. */
export type FileSummary = Omit<ImportFile, "table" | "fixes" | "mapping" | "types"> & { rows: number };

/** One facility's move. One row per facility. */
export type Migration = {
  orgId: string;
  facilityId: string;
  oldSystem: string;
  /** The last month filed from the old system. */
  filedMonth: string;
  filed: Filed;
  /** Causes people wrote for differences, by line. */
  causes: Record<string, string>;
  /** Who set the old system to read-only, and when. */
  oldReadOnlyAt: Date | null;
  oldReadOnlyBy: string | null;
  switchedAt: Date | null;
  switchedBy: string | null;
};

/** The switch can't finish yet. */
export class NotReadyToSwitch extends Error {
  constructor(public readonly reasons: string[]) {
    super(reasons.join(" "));
  }
}

export const cleanMonth = (m: string): string => {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(m)) throw new InvalidEntry("Pick a month.");
  return m;
};

/** A mapping from a form: field to column index. Refuses columns that don't exist and one column used twice. */
export function cleanMapping(kind: FileKind, raw: Record<string, string>, columns: number): Mapping {
  const out: Mapping = {};
  const used = new Map<number, Field>();
  for (const f of KIND_FIELDS[kind].fields) {
    const v = raw[f];
    if (v === undefined || v === "") continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n >= columns) throw new InvalidEntry("Pick a column from the file.");
    const other = used.get(n);
    if (other) throw new InvalidEntry(`${FIELDS[other]} and ${FIELDS[f]} can't both come from the same column.`);
    used.set(n, f);
    out[f] = n;
  }
  const missing = KIND_FIELDS[kind].required.filter((f) => out[f] === undefined);
  if (missing.length) throw new InvalidEntry(`Say which column is ${missing.map((f) => FIELDS[f].toLowerCase()).join(" and ")}.`);
  return out;
}

/** The numbers typed from filed reports. Blank means the line wasn't typed in. */
export function cleanFiled(raw: Record<string, string>): Filed {
  const out: Filed = {};
  for (const [key, v] of Object.entries(raw)) {
    const s = v.replace(/[$,\s]/g, "");
    if (!s) continue;
    const n = Number(s);
    const [form, , no] = key.split("|") as [ReportId, string, string];
    if (!Number.isFinite(n) || n < 0) throw new InvalidEntry(`${form} line ${no} must be a number, zero or more.`);
    out[key] = n;
  }
  return out;
}
