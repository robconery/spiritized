/** Where each entry stands, what to do next, and QuickBooks' refusals in plain words. */
import { type Entry, VOIDED, fingerprint } from "./entries";

export type LinkKind = Entry["kind"] | "customer" | "vendor" | "item";
export type Link = {
  orgId: string;
  realmId: string;
  kind: LinkKind;
  localId: string;
  qboId: string | null;
  syncToken: string | null;
  fingerprint: string | null;
  requestId: string | null;
  attempts: number;
  nextTryAt: Date | null;
  failed: boolean;
  code: string | null;
  detail: string | null;
  syncedAt: Date | null;
  claim: string | null;
  claimUntil: Date | null;
};

/** QuickBooks said no, with its error code. Trying again unchanged won't help. */
export class BooksRefused extends Error {
  constructor(
    public readonly code: string,
    public readonly detail: string,
  ) {
    super(`QuickBooks refused (${code}): ${detail}`);
  }
}

export const MAX_ATTEMPTS = 6;
/** Longer than Intuit's own two-minute limit on a request. */
export const SEND_CLAIM_MS = 3 * 60_000;
/** 2, 4, 8, 16, 32 minutes. Intuit asks for at least a minute after a rate limit. */
export const nextTry = (attempts: number, now: Date) => new Date(now.getTime() + Math.min(60, 2 ** attempts) * 60_000);

export type Step = "create" | "replace" | "void" | null;

/**
 * What an entry needs next, or null when there is nothing to send.
 * An invoice voided while its first try is still unanswered is sent once more under the same
 * request id: QuickBooks answers with the invoice it already made, and then it can be voided.
 */
export function nextStep(e: Entry, l: Link | undefined, now: Date): Step {
  if (e.waiting || !e.doc || l?.failed || (l?.nextTryAt && l.nextTryAt > now)) return null;
  if (!l?.qboId) return e.want === "post" || (e.want === "void" && l?.requestId) ? "create" : null;
  if (e.want === "gone" || l.fingerprint === VOIDED) return null;
  if (e.want === "void") return "void";
  return l.fingerprint === fingerprint(e.doc) || e.kind === "invoice" || e.kind === "bill" ? null : "replace";
}

export type RowState = "synced" | "waiting" | "failed";
export type Row = { kind: Entry["kind"]; localId: string; title: string; who: string; on: string; cents: number; state: RowState; note: string; fix: string | null; canRetry: boolean };

/** One line on the status screen. */
export function rowOf(e: Entry, l: Link | undefined, now: Date): Row | null {
  const base = { kind: e.kind, localId: e.localId, title: e.title, who: e.who, on: e.on, cents: e.cents, fix: null, canRetry: false };
  // Voided or undone before it was ever sent: QuickBooks never needs to hear of it.
  if (e.want !== "post" && !l?.qboId && !l?.requestId) return null;
  if (l?.failed) {
    const x = explain(l.code ?? "", l.detail ?? "", e);
    return { ...base, state: "failed", note: x.reason, fix: x.fix, canRetry: true };
  }
  if (e.want === "gone" && l?.qboId) return { ...base, state: "failed", note: "This receipt was undone in Proofline after its bill went to QuickBooks.", fix: "Delete the bill in QuickBooks if it was a mistake.", canRetry: false };
  if (e.want === "void" && l?.fingerprint === VOIDED) return { ...base, state: "synced", note: "Voided in QuickBooks too." };
  if (e.waiting) return { ...base, state: "waiting", note: e.waiting };
  if (nextStep(e, l ? { ...l, nextTryAt: null } : l, now)) {
    if (l?.nextTryAt && l.nextTryAt > now) return { ...base, state: "waiting", note: `QuickBooks didn't answer. Trying again by itself in ${Math.max(1, Math.ceil((l.nextTryAt.getTime() - now.getTime()) / 60_000))} min.`, canRetry: true };
    return { ...base, state: "waiting", note: e.want === "void" ? "Voided here. QuickBooks is next." : l?.qboId ? "Changed here since it was sent. The update goes next." : "Goes across on the next sync." };
  }
  return { ...base, state: "synced", note: "In QuickBooks." };
}

/** What went wrong and what to do, for QuickBooks' error codes. Codes: developer.intuit.com, Error codes. */
export function explain(code: string, detail: string, e: Pick<Entry, "kind" | "title" | "who">): { reason: string; fix: string } {
  const again = "then press Try again.";
  switch (code) {
    case "6140":
      return { reason: `QuickBooks already has ${e.kind === "invoice" ? "an invoice" : e.kind === "bill" ? "a bill" : "a journal entry"} with this number. Someone may have typed it in.`, fix: `Delete or renumber that one in QuickBooks, ${again}` };
    case "6240":
      return { reason: `QuickBooks already uses the name ${e.who} for someone else.`, fix: `Rename that customer, supplier or employee in QuickBooks, ${again}` };
    case "6200":
    case "6210":
      return { reason: "The books for that date are closed in QuickBooks.", fix: `Move the closing date back in QuickBooks (Account and settings, Advanced), ${again}` };
    case "5010":
      return { reason: "Someone changed this in QuickBooks after Proofline sent it, so Proofline left it alone.", fix: "Fix it in QuickBooks, or press Try again to replace it with Proofline's version." };
    case "610":
      return { reason: "This was deleted in QuickBooks.", fix: "Leave it, or press Try again to send it as a new entry." };
    case "2500":
    case "6250":
    case "6430":
      return { reason: "An account, customer or supplier it uses was removed or made inactive in QuickBooks.", fix: `Make it active again in QuickBooks, or read the accounts again and confirm the mapping, ${again}` };
    case "6190":
      return { reason: "This QuickBooks subscription has ended or has a billing problem.", fix: `Sort out the subscription with Intuit, ${again}` };
    case "5020":
      return { reason: "The person who connected QuickBooks isn't allowed to add this.", fix: "Ask someone with full QuickBooks access to connect it again." };
    case "gave-up":
      return { reason: `QuickBooks didn't answer after ${MAX_ATTEMPTS} tries.`, fix: "Check that QuickBooks opens for you, then press Try again." };
    default:
      return { reason: `QuickBooks refused it${detail ? `: ${detail.replace(/\s+/g, " ").slice(0, 200)}` : "."}`, fix: `Fix that in QuickBooks, ${again}` };
  }
}

/** Refusals that mean a remembered customer, supplier or item is no good any more. */
export const STALE_PARTY = new Set(["2500", "6250", "610"]);
