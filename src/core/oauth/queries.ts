import type { AuthCode, Grant, OAuthClient, OAuthToken } from "./model";

export interface ClientLookup {
  byId(id: string): Promise<OAuthClient | null>;
}

export interface CodeLookup {
  byHash(hash: string): Promise<AuthCode | null>;
}

/** A token by hash, revoked or not; callers check expiry and revocation. */
export interface TokenLookup {
  byHash(hash: string): Promise<OAuthToken | null>;
}

/** Apps connected to a company, one row per live grant. */
export interface GrantList {
  forOrg(orgId: string): Promise<Grant[]>;
}
