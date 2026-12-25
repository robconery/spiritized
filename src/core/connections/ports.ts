import type { ConnectState, Connection, Provider, TokenSet } from "./model";

/** Where to send someone to allow access. */
export interface SignInLink {
  urlFor(state: string): string;
}

/** The provider's token endpoints. Throws NeedsReconnect when it refuses the token, TryLater when it can't answer. */
export interface TokenDesk {
  exchange(code: string): Promise<TokenSet>;
  refresh(refreshToken: string): Promise<TokenSet>;
  revoke(tokens: { access: string; refresh: string }): Promise<void>;
}

/** Stores and forgets connections. */
export interface ConnectionWriter {
  connect(c: Connection): Promise<void>;
  forget(orgId: string, provider: Provider): Promise<void>;
  markBroken(orgId: string, provider: Provider, reason: string): Promise<void>;
}

/** Lets one request at a time refresh a connection's tokens. */
export interface RefreshLease {
  /** Takes the claim if nobody holds a live one and the version is still the one seen. Read the connection back to know. */
  claim(i: { orgId: string; provider: Provider; version: number; claim: string; now: Date; until: Date }): Promise<void>;
  /** Stores new tokens, only while this claim still holds. */
  keep(i: { orgId: string; provider: Provider; claim: string; sealedAccess: string; sealedRefresh: string; expiresAt: Date; refreshExpiresAt: Date | null }): Promise<void>;
  release(orgId: string, provider: Provider, claim: string): Promise<void>;
}

/** Remembers when a connection was last looked at, so the timer takes turns. */
export interface CheckLog {
  checked(orgId: string, provider: Provider, at: Date): Promise<void>;
}

/** Stores started sign-ins. Spending one is a single write that only the first caller wins. */
export interface StateWriter {
  issue(s: ConnectState): Promise<void>;
  spend(hash: string, by: string): Promise<void>;
}

export interface Pause {
  wait(ms: number): Promise<void>;
}
