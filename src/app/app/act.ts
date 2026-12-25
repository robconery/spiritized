import { DraftNotPending } from "@/core/agents/model";
import { CannotClose } from "@/core/close/model";
import { InvalidEntry, NotYours, PeriodClosed } from "@/core/ledger/model";
import { NotReadyToSwitch } from "@/core/migration/model";
import { InvoiceLocked } from "@/core/sales/model";
import { NotAllowed, ReadOnlyCompany } from "@/core/tenancy/model";
import { KeyNotFound } from "@/core/access/model";
import { OAuthRefused } from "@/core/oauth/model";
import { KeyRejected } from "@/core/ai/model";
import { ConnectionRefused, NeedsReconnect, TryLater } from "@/core/connections/model";
import { BooksRefused } from "@/core/quickbooks/model/sync";

export type FormState = { ok: boolean; message: string; at?: number } | null;
export type KeyState = (NonNullable<FormState> & { key?: string }) | null;

const KNOWN = [InvalidEntry, PeriodClosed, NotYours, NotAllowed, ReadOnlyCompany, CannotClose, DraftNotPending, InvoiceLocked, KeyNotFound, OAuthRefused, KeyRejected, ConnectionRefused, NeedsReconnect, TryLater, BooksRefused, NotReadyToSwitch];

/** Runs an action and turns a refusal from the core into a message for the form. Anything else is a real error. */
export async function act(run: () => Promise<unknown>, done: string): Promise<FormState> {
  try {
    const note = await run();
    return { ok: true, message: typeof note === "string" && note.includes(" ") ? note : done, at: Date.now() };
  } catch (err) {
    if (KNOWN.some((K) => err instanceof K)) {
      const msg = err instanceof CannotClose ? err.reasons.join(" ") : (err as Error).message;
      return { ok: false, message: msg, at: Date.now() };
    }
    throw err;
  }
}

export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const optStr = (f: FormData, k: string) => str(f, k) || null;
export const numOf = (f: FormData, k: string) => {
  const v = str(f, k).replace(/,/g, "");
  return v === "" ? NaN : Number(v);
};
export const optNum = (f: FormData, k: string) => {
  const v = str(f, k).replace(/,/g, "");
  return v === "" ? null : Number(v);
};
