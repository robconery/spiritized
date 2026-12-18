import type { AuthCode, OAuthClient, OAuthToken } from "./model";

/** Registers OAuth clients. */
export interface ClientWriter {
  register(client: OAuthClient): Promise<void>;
}

/** Issues and spends authorization codes. */
export interface CodeWriter {
  issue(code: AuthCode): Promise<void>;
  spend(hash: string, at: Date): Promise<void>;
}

/** Issues and revokes tokens. */
export interface TokenWriter {
  issue(tokens: OAuthToken[]): Promise<void>;
  revoke(hash: string, at: Date): Promise<void>;
  revokeGrant(orgId: string, grantId: string, at: Date): Promise<void>;
}
