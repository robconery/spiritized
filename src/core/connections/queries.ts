import type { ConnectState, Connection, Provider } from "./model";

export interface ConnectionLookup {
  forOrg(orgId: string, provider: Provider): Promise<Connection | null>;
  /** The company holding this Square merchant or QuickBooks company, or null. */
  holderOf(provider: Provider, env: string, externalId: string): Promise<string | null>;
  /** Working connections, the longest unchecked first. */
  due(env: Partial<Record<Provider, string>>, limit: number): Promise<{ orgId: string; provider: Provider }[]>;
}

export interface StateLookup {
  byHash(hash: string): Promise<ConnectState | null>;
}
