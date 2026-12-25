import type { Account, Mapping } from "./model/accounts";
import type { Link } from "./model/sync";

export type BooksSetup = { orgId: string; realmId: string; chart: Account[]; customNumbers: boolean; readAt: Date; mapping: Mapping | null; startsOn: string | null; confirmedBy: string | null; confirmedAt: Date | null };

export interface BooksSetupReader {
  setup(orgId: string, realmId: string): Promise<BooksSetup | null>;
}

/** What has been sent to one QuickBooks company. */
export interface LinkReader {
  forRealm(orgId: string, realmId: string): Promise<Link[]>;
  one(k: Pick<Link, "orgId" | "realmId" | "kind" | "localId">): Promise<Link | null>;
}
