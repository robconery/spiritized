import type { Account, Mapping } from "./model/accounts";
import type { Doc, InvoiceDoc, Party } from "./model/entries";
import type { Link, LinkKind } from "./model/sync";

/** Which QuickBooks company, and a token that works for it. */
export type Books = { realmId: string; access: string };
export type Posted = { id: string; syncToken: string };

/** The month's cost of goods. Null when it hasn't been worked out; `complete` is false when a cost is missing. */
export interface MonthlyCosts {
  forMonth(orgId: string, facilityId: string, month: string): Promise<{ cogsCents: number; complete: boolean } | null>;
}

/** Reads the chart of accounts, and whether the company lets apps set invoice numbers. */
export interface ChartOfAccounts {
  read(b: Books): Promise<{ accounts: Account[]; customNumbers: boolean }>;
}

/** Finds a customer, supplier or sales item in QuickBooks by name, or adds it. Returns its id. */
export interface BooksParties {
  customer(b: Books, p: Party): Promise<string>;
  vendor(b: Books, p: Party): Promise<string>;
  salesItem(b: Books, incomeAccountId: string): Promise<string>;
}

/** Ids of the customer or supplier and the sales item a document points at. */
export type Refs = { partyId: string | null; itemId: string | null; sendNumber: boolean };

/** Writes entries. The same requestId twice makes one entry. Throws BooksRefused, TryLater or NeedsReconnect. */
export interface BooksEntries {
  create(b: Books, doc: Doc, refs: Refs, requestId: string): Promise<Posted>;
  /** Puts a new version over an entry. With no syncToken, takes the one QuickBooks has now. */
  replace(b: Books, at: { id: string; syncToken: string | null }, doc: Exclude<Doc, InvoiceDoc>, refs: Refs, requestId: string): Promise<Posted>;
  void(b: Books, at: { id: string; syncToken: string | null }, requestId: string): Promise<Posted>;
}

/** Stores a QuickBooks company's chart and mapping. */
export interface BooksSetupWriter {
  readChart(i: { orgId: string; realmId: string; accounts: Account[]; customNumbers: boolean; at: Date }): Promise<void>;
  confirm(i: { orgId: string; realmId: string; mapping: Mapping; startsOn: string; by: string; at: Date }): Promise<void>;
}

type Key = { orgId: string; realmId: string; kind: LinkKind; localId: string };

/** Takes and settles one entry at a time. */
export interface LinkClaims {
  /** Takes the entry unless someone is sending it. Keeps the request id of an unanswered try. Read it back to know. */
  claim(k: Key, i: { claim: string; requestId: string; now: Date; until: Date }): Promise<void>;
  /** Writes how the try went and lets go, only while this claim still holds. */
  settle(k: Key, claim: string, r: Pick<Link, "qboId" | "syncToken" | "fingerprint" | "requestId" | "attempts" | "nextTryAt" | "failed" | "code" | "detail" | "syncedAt">): Promise<void>;
}

/** Remembers customers, suppliers and items, and clears a failure for another go. */
export interface LinkNotes {
  remember(k: Key, qboId: string, at: Date): Promise<void>;
  forget(k: Key): Promise<void>;
  tryAgain(k: Key, fresh: { newEntry: boolean; anyVersion: boolean }): Promise<void>;
}
