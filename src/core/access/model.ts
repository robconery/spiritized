/**
 * API keys for the MCP server (D-021). A key acts as one person in one company,
 * with that person's role. Only a SHA-256 hash is stored; the key itself is shown once.
 */
import { InvalidEntry } from "../ledger/model";

export type ApiKey = {
  id: string;
  orgId: string;
  userId: string;
  name: string;
  /** The first characters of the key, so people can tell their keys apart. */
  prefix: string;
  hash: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
};

/** What a list of keys shows: never the hash. */
export type ApiKeyView = Omit<ApiKey, "hash"> & { ownerName: string };

export const KEY_PREFIX = "sk_sp_";

export class KeyNotFound extends Error {}

export async function hashKey(key: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function cleanKeyName(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  if (!n) throw new InvalidEntry("Name the key after where you'll use it, for example Claude on my laptop.");
  if (n.length > 60) throw new InvalidEntry("Keep the name under 60 characters.");
  return n;
}

/** A Bearer token from an Authorization header, or null. */
export function bearer(header: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  return m && m[1].startsWith(KEY_PREFIX) ? m[1] : null;
}

/** Keys are touched at most once an hour, so reads don't turn into writes. */
export const shouldTouch = (k: Pick<ApiKey, "lastUsedAt">, now: Date) => !k.lastUsedAt || now.getTime() - k.lastUsedAt.getTime() > 60 * 60 * 1000;
