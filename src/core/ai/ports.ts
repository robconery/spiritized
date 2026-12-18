import type { AiConnection, AiProvider } from "./model";

/** Stores a company's AI connections. */
export interface AiKeyWriter {
  connect(conn: AiConnection): Promise<void>;
  remove(orgId: string, provider: AiProvider): Promise<void>;
  choose(orgId: string, provider: AiProvider): Promise<void>;
}

/** Encrypts keys at rest. */
export interface SecretBox {
  seal(plain: string): Promise<string>;
  open(sealed: string): Promise<string>;
}

/** Asks the provider whether a key works, without spending tokens. */
export interface KeyCheck {
  works(provider: AiProvider, key: string): Promise<"ok" | "rejected" | "unreachable">;
}
