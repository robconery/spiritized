/**
 * OAuth 2.1 for the MCP server (D-022), so Claude, ChatGPT and other clients connect
 * with a sign-in instead of a pasted key. Authorization code with PKCE (S256) only,
 * dynamic client registration, rotating refresh tokens. Only hashes of codes and
 * tokens are stored.
 */
import { hashKey } from "../access/model";

export type OAuthClient = { id: string; name: string; redirectUris: string[]; createdAt: Date };

export type AuthCode = {
  hash: string;
  clientId: string;
  orgId: string;
  userId: string;
  redirectUri: string;
  challenge: string;
  expiresAt: Date;
  usedAt: Date | null;
};

export type OAuthToken = {
  hash: string;
  kind: "access" | "refresh";
  /** Every token from one approval shares a grant, so disconnecting revokes them together. */
  grantId: string;
  clientId: string;
  orgId: string;
  userId: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt: Date | null;
};

/** A connected app as the Connect page lists it. */
export type Grant = { grantId: string; clientName: string; userId: string; userName: string; connectedAt: Date; lastTokenAt: Date };

export const CODE_TTL_S = 10 * 60;
export const ACCESS_TTL_S = 60 * 60;
export const REFRESH_TTL_S = 90 * 24 * 60 * 60;
export const ACCESS_PREFIX = "pl_at_";
export const REFRESH_PREFIX = "pl_rt_";

/** A refusal at the token or authorize endpoint, with its OAuth error code. */
export class OAuthRefused extends Error {
  constructor(
    public readonly code: "invalid_request" | "invalid_client" | "invalid_grant" | "unauthorized_client" | "unsupported_grant_type" | "invalid_redirect_uri" | "invalid_client_metadata" | "access_denied",
    message: string,
  ) {
    super(message);
  }
}

/** Redirect URIs must be https, or http on this machine (Claude Code, local tools). No fragments. */
export function checkRedirectUri(uri: string): string {
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    throw new OAuthRefused("invalid_redirect_uri", `Not a URL: ${uri}`);
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]";
  if (u.hash) throw new OAuthRefused("invalid_redirect_uri", "Redirect URIs can't have a fragment.");
  if (u.protocol === "https:" || (u.protocol === "http:" && local)) return u.toString();
  // Native apps may use a private-use scheme (com.example.app:/callback).
  if (/^[a-z][a-z0-9+.-]*\.[a-z0-9+.-]+:$/.test(u.protocol)) return u.toString();
  throw new OAuthRefused("invalid_redirect_uri", "Redirect URIs must use https.");
}

export function cleanClientName(name: unknown): string {
  const n = typeof name === "string" ? name.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  return n || "An AI assistant";
}

/** RFC 7636: BASE64URL(SHA256(verifier)) must equal the challenge. */
export async function pkceMatches(verifier: string, challenge: string): Promise<boolean> {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return b64 === challenge;
}

export const secondsFrom = (now: Date, s: number) => new Date(now.getTime() + s * 1000);
export const hashSecret = hashKey;

/** The client's display name for a consent screen, guessed from its redirect when it gave none. */
export function knownClient(c: OAuthClient): string {
  const hosts = c.redirectUris.map((u) => {
    try {
      return new URL(u).hostname;
    } catch {
      return "";
    }
  });
  if (hosts.some((h) => h === "claude.ai" || h === "claude.com" || h.endsWith(".claude.ai") || h.endsWith(".claude.com"))) return "Claude";
  if (hosts.some((h) => h === "chatgpt.com" || h.endsWith(".chatgpt.com") || h.endsWith(".openai.com"))) return "ChatGPT";
  return c.name;
}
