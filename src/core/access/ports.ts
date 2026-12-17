import type { ApiKey } from "./model";

/** Stores API keys. */
export interface KeyWriter {
  add(key: ApiKey): Promise<void>;
  revoke(orgId: string, id: string, at: Date): Promise<void>;
  touch(id: string, at: Date): Promise<void>;
}

/** Long random secrets for keys. */
export interface SecretGen {
  next(): string;
}
