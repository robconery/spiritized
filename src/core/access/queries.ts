import type { ApiKey, ApiKeyView } from "./model";

/** Finds a live (not revoked) key by its hash. */
export interface KeyLookup {
  byHash(hash: string): Promise<ApiKey | null>;
}

/** A company's keys, newest first, revoked ones included. */
export interface KeyList {
  forOrg(orgId: string): Promise<ApiKeyView[]>;
}
