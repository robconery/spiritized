import type { AiConnection, AiProvider } from "./model";

/** What the Connect page shows: no secrets. */
export type AiConnectionView = { provider: AiProvider; hint: string; addedBy: string; addedAt: Date; active: boolean };

export interface AiConnections {
  forOrg(orgId: string): Promise<AiConnectionView[]>;
}

/** The sealed keys, for the server to pick Ask's model. */
export interface AiSecrets {
  forOrg(orgId: string): Promise<AiConnection[]>;
}
