/**
 * Accounts a company connects with a sign-in: Square and QuickBooks Online. One connection per
 * company and provider. Tokens are stored sealed. The rules both share live here: who may
 * connect, the one-time state, when to refresh, and what happens when the provider says no.
 */
import { type Acting, must } from "../tenancy/model";

export type Provider = "square" | "quickbooks";
export const PROVIDERS: Record<Provider, { name: string; refreshAheadMs: number }> = {
  // Square access tokens last 30 days and Square asks for a new one every 7 days or less.
  square: { name: "Square", refreshAheadMs: 24 * 86_400_000 },
  // Intuit access tokens last an hour.
  quickbooks: { name: "QuickBooks", refreshAheadMs: 5 * 60_000 },
};

/** What the provider hands back. `externalId` is the Square merchant; Intuit sends its company id on the redirect instead. */
export type TokenSet = { access: string; refresh: string; expiresAt: Date; refreshExpiresAt: Date | null; externalId: string | null };

export type Connection = {
  orgId: string;
  provider: Provider;
  env: string;
  /** Square's merchant id or Intuit's company (realm) id. */
  externalId: string;
  sealedAccess: string;
  sealedRefresh: string;
  expiresAt: Date;
  refreshExpiresAt: Date | null;
  /** Why it stopped working, in plain words. Null while it works. */
  broken: string | null;
  connectedBy: string;
  connectedAt: Date;
  checkedAt: Date | null;
  /** Goes up by one with every refresh, so a late refresh can't put back an old token. */
  version: number;
  claim: string | null;
  claimUntil: Date | null;
};

/** A sign-in someone started. Stored by hash, used once, good for ten minutes. */
export type ConnectState = { hash: string; provider: Provider; orgId: string; userId: string; expiresAt: Date; usedBy: string | null };

export const STATE_TTL_MS = 10 * 60_000;
/** Longer than any refresh call takes. A crashed refresh frees the connection after this. */
export const CLAIM_MS = 30_000;

/** A refusal to show the person as it is. */
export class ConnectionRefused extends Error {}
/** The provider no longer accepts our tokens. Someone has to connect again. */
export class NeedsReconnect extends Error {}
/** Nothing is wrong that time won't fix: a timeout, a rate limit, the provider is down. */
export class TryLater extends Error {}

export const needsRefresh = (c: Pick<Connection, "provider" | "expiresAt">, now: Date) => c.expiresAt.getTime() - now.getTime() < PROVIDERS[c.provider].refreshAheadMs;

/** Owners connect accounts. */
export const mustConnect = (who: Acting) => must(who, "setup");

/** Disconnecting stays open to the owner of a read-only company, so a lapsed plan never traps their account. */
export const mustDisconnect = (who: Acting) => must({ role: who.role }, "setup");

/** Asks for a token that works. `refused` is one the provider just turned down; `again` when a fresh one was turned down too. */
type Opener = { execute(i: { orgId: string; provider: Provider; refused?: { token: string; again: boolean } }): Promise<string> };

/**
 * Runs a call with a working token. When the provider turns the token down early, it is
 * refreshed and the call runs once more. Turned down twice, the connection is marked broken.
 */
export async function withAccess<T>(open: Opener, key: { orgId: string; provider: Provider }, call: (access: string) => Promise<T>): Promise<T> {
  const token = await open.execute(key);
  try {
    return await call(token);
  } catch (err) {
    if (!(err instanceof NeedsReconnect)) throw err;
    const fresh = await open.execute({ ...key, refused: { token, again: false } });
    try {
      return await call(fresh);
    } catch (second) {
      if (second instanceof NeedsReconnect) await open.execute({ ...key, refused: { token: fresh, again: true } });
      throw second;
    }
  }
}
