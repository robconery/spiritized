import type { Actor } from "../floor/commands";
import type { Clock, IdGen } from "../shared/ports";
import { ACCESS_TTL_S, CODE_TTL_S, OAuthRefused, REFRESH_TTL_S, checkRedirectUri, cleanClientName, hashSecret, pkceMatches, secondsFrom } from "./model";
import type { ClientWriter, CodeWriter, TokenWriter } from "./ports";
import type { ClientLookup, CodeLookup, GrantList, TokenLookup } from "./queries";

/** RFC 7591 dynamic registration. Public clients only (PKCE, no secret). Returns the client id. */
export class RegisterClient {
  constructor(private readonly d: { clients: ClientWriter; ids: IdGen; clock: Clock }) {}
  async execute(input: { name: unknown; redirectUris: unknown }): Promise<string> {
    if (!Array.isArray(input.redirectUris) || !input.redirectUris.length || input.redirectUris.length > 10) throw new OAuthRefused("invalid_redirect_uri", "Send one to ten redirect_uris.");
    const redirectUris = input.redirectUris.map((u) => checkRedirectUri(String(u)));
    const id = `plc_${this.d.ids.next()}`;
    await this.d.clients.register({ id, name: cleanClientName(input.name), redirectUris, createdAt: this.d.clock.now() });
    return id;
  }
}

/** A signed-in person approved a client for one of their companies. Stores the code the caller made. */
export class ApproveClient {
  constructor(private readonly d: { clients: ClientLookup; codes: CodeWriter; clock: Clock }) {}
  async execute(input: { who: Actor; clientId: string; redirectUri: string; challenge: string; method: string; code: string }): Promise<void> {
    const client = await this.d.clients.byId(input.clientId);
    if (!client) throw new OAuthRefused("invalid_client", "That app isn't registered.");
    if (!client.redirectUris.includes(input.redirectUri)) throw new OAuthRefused("invalid_redirect_uri", "That redirect isn't one the app registered.");
    if (input.method !== "S256" || !/^[A-Za-z0-9\-_]{43}$/.test(input.challenge)) throw new OAuthRefused("invalid_request", "PKCE with S256 is required.");
    await this.d.codes.issue({ hash: await hashSecret(input.code), clientId: client.id, orgId: input.who.orgId, userId: input.who.userId, redirectUri: input.redirectUri, challenge: input.challenge, expiresAt: secondsFrom(this.d.clock.now(), CODE_TTL_S), usedAt: null });
  }
}

/** Trades a code for tokens the caller made. Each code works once, within ten minutes. */
export class ExchangeCode {
  constructor(private readonly d: { codes: CodeLookup; spend: CodeWriter; tokens: TokenWriter; ids: IdGen; clock: Clock }) {}
  async execute(input: { code: string; clientId: string; redirectUri: string; verifier: string; access: string; refresh: string }): Promise<void> {
    const now = this.d.clock.now();
    const hash = await hashSecret(input.code);
    const c = await this.d.codes.byHash(hash);
    if (!c || c.usedAt || c.expiresAt < now) throw new OAuthRefused("invalid_grant", "The code is unknown, used or expired.");
    if (c.clientId !== input.clientId || c.redirectUri !== input.redirectUri) throw new OAuthRefused("invalid_grant", "The code was issued to another app or redirect.");
    if (!(await pkceMatches(input.verifier, c.challenge))) throw new OAuthRefused("invalid_grant", "The code verifier doesn't match.");
    await this.d.spend.spend(hash, now);
    const grantId = this.d.ids.next();
    const base = { grantId, clientId: c.clientId, orgId: c.orgId, userId: c.userId, createdAt: now, revokedAt: null };
    await this.d.tokens.issue([
      { ...base, hash: await hashSecret(input.access), kind: "access", expiresAt: secondsFrom(now, ACCESS_TTL_S) },
      { ...base, hash: await hashSecret(input.refresh), kind: "refresh", expiresAt: secondsFrom(now, REFRESH_TTL_S) },
    ]);
  }
}

/** Trades a refresh token for new tokens and retires the old one. Reusing a retired one ends the grant. */
export class RefreshTokens {
  constructor(private readonly d: { tokens: TokenLookup; writer: TokenWriter; clock: Clock }) {}
  async execute(input: { refresh: string; clientId: string; access: string; nextRefresh: string }): Promise<void> {
    const now = this.d.clock.now();
    const hash = await hashSecret(input.refresh);
    const t = await this.d.tokens.byHash(hash);
    if (!t || t.kind !== "refresh" || t.clientId !== input.clientId) throw new OAuthRefused("invalid_grant", "Unknown refresh token.");
    if (t.revokedAt) {
      await this.d.writer.revokeGrant(t.orgId, t.grantId, now);
      throw new OAuthRefused("invalid_grant", "That refresh token was already used. Connect again.");
    }
    if (t.expiresAt < now) throw new OAuthRefused("invalid_grant", "The refresh token expired. Connect again.");
    await this.d.writer.revoke(hash, now);
    const base = { grantId: t.grantId, clientId: t.clientId, orgId: t.orgId, userId: t.userId, createdAt: now, revokedAt: null };
    await this.d.writer.issue([
      { ...base, hash: await hashSecret(input.access), kind: "access", expiresAt: secondsFrom(now, ACCESS_TTL_S) },
      { ...base, hash: await hashSecret(input.nextRefresh), kind: "refresh", expiresAt: secondsFrom(now, REFRESH_TTL_S) },
    ]);
  }
}

/** Disconnects an app. People disconnect their own; an owner can disconnect anyone's. */
export class Disconnect {
  constructor(private readonly d: { grants: GrantList; writer: TokenWriter; clock: Clock }) {}
  async execute(input: { who: Actor; grantId: string }): Promise<void> {
    const g = (await this.d.grants.forOrg(input.who.orgId)).find((x) => x.grantId === input.grantId);
    if (!g) throw new OAuthRefused("invalid_request", "That connection wasn't found.");
    if (g.userId !== input.who.userId && input.who.role !== "owner") throw new OAuthRefused("access_denied", "Only an owner can disconnect someone else's app.");
    await this.d.writer.revokeGrant(input.who.orgId, g.grantId, this.d.clock.now());
  }
}
