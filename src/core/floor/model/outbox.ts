/**
 * The outbox: floor entries kept on the phone until the ledger has them. These are the rules;
 * the storage and the sending live in src/app/lib/device.
 */
import type { EntryKind, Field, FloorEntry } from "./entries";
import { batchIdOf } from "./entries";

/** Waiting to send, refused and in need of a person, or recorded but not yet on the page. */
export type OutboxStatus = "waiting" | "look" | "sent";
export type OutboxEntry = FloorEntry & {
  userId: string;
  /** Order of entry on this phone. */
  seq: number;
  status: OutboxStatus;
  /** Why the server refused it. */
  reason: string | null;
  /** The server's time when it was recorded. */
  sentAt: string | null;
  /** What it says in the list: "RB-0101, RB-0102 · 52 · 125". */
  summary: string;
};

/** What the server said about one entry. */
export type Receipt = { id: string; ok: true } | { id: string; ok: false; reason: string };

export const ENTRY_TITLES: Record<EntryKind, string> = {
  reading: "Reading",
  mash: "Mash started",
  still: "Still run",
  fill: "Barrels filled",
  regauge: "Barrel regauged",
  dump: "Barrel dumped",
  toproc: "Moved to processing",
  bottle: "Bottling run",
  remove: "Bottles out of bond",
  loss: "Loss",
};

/** Entries sent in one request, and the most fields they carry together (a fill can name 200 barrels). */
export const BATCH_ENTRIES = 40;
export const BATCH_FIELDS = 800;

/** The next entries to send, oldest first. Always at least one when any is waiting. */
export function nextBatch(entries: OutboxEntry[]): OutboxEntry[] {
  const out: OutboxEntry[] = [];
  let fields = 0;
  for (const e of entries.filter((x) => x.status === "waiting").sort((a, b) => a.seq - b.seq)) {
    fields += e.fields.length;
    if (out.length && (out.length >= BATCH_ENTRIES || fields > BATCH_FIELDS)) break;
    out.push(e);
  }
  return out;
}

/** An entry after the server answered. An entry it said nothing about keeps waiting. */
export function settle(entry: OutboxEntry, receipt: Receipt | undefined, at: string): OutboxEntry {
  if (!receipt) return entry;
  return receipt.ok ? { ...entry, status: "sent", reason: null, sentAt: at } : { ...entry, status: "look", reason: receipt.reason };
}

/** True when a page the server rendered at `renderedAt` already shows this entry. Both times are the server's. */
export const shownBy = (e: OutboxEntry, renderedAt: string) => e.status === "sent" && e.sentAt !== null && e.sentAt <= renderedAt;

/** Seconds to wait before trying again after `failures` failed tries in a row. */
export const retryDelay = (failures: number) => [2, 4, 8, 15, 30][Math.min(Math.max(failures, 1), 5) - 1];

/** What entries this page doesn't show yet have changed on the floor, so a barrel isn't offered twice. */
export function heldBy(entries: OutboxEntry[]) {
  const live = entries.filter((e) => e.status !== "look");
  const values = (kind: EntryKind, name: string) => new Set(live.filter((e) => e.kind === kind).flatMap((e) => valuesOf(e.fields, name)));
  return {
    filled: values("fill", "barrelId"),
    dumped: values("dump", "barrelId"),
    busy: values("mash", "vesselId"),
    mashes: live.filter((e) => e.kind === "mash").map((e) => ({ batchId: batchIdOf(e.id), spirit: valuesOf(e.fields, "spirit")[0] ?? "Mash" })),
  };
}

const valuesOf = (fields: Field[], name: string) => fields.filter(([k]) => k === name).map(([, v]) => v);

/** One short line for the list, barrels first. `names` turns ids into what the form showed. */
export function summarize(fields: Field[], names: Map<string, string>): string {
  const parts = new Map<string, string[]>();
  const barrelsFirst = [...fields].sort(([a], [b]) => Number(b === "barrelId") - Number(a === "barrelId"));
  for (const [k, v] of barrelsFirst) if (v.trim() && k !== "facilityId") parts.set(k, [...(parts.get(k) ?? []), names.get(`${k}=${v}`) ?? names.get(v) ?? v]);
  return [...parts].map(([k, v]) => `${names.has(`label:${k}`) ? `${names.get(`label:${k}`)} ` : ""}${v.length > 4 ? `${v.slice(0, 3).join(", ")} and ${v.length - 3} more` : v.join(", ")}`).join(" · ");
}
