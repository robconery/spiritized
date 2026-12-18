import { and, eq, isNull, max, min } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { AuthCode, Grant, OAuthClient, OAuthToken } from "../../core/oauth/model";
import type { ClientWriter, CodeWriter, TokenWriter } from "../../core/oauth/ports";
import type { ClientLookup, CodeLookup, GrantList, TokenLookup } from "../../core/oauth/queries";
import * as t from "../../db/schema";

type Db = DrizzleD1Database<Record<string, never>>;

export class D1ClientLookup implements ClientLookup {
  constructor(private readonly db: Db) {}
  async byId(id: string): Promise<OAuthClient | null> {
    const [r] = await this.db.select().from(t.oauthClient).where(eq(t.oauthClient.id, id)).limit(1);
    return r ?? null;
  }
}

export class D1CodeLookup implements CodeLookup {
  constructor(private readonly db: Db) {}
  async byHash(hash: string): Promise<AuthCode | null> {
    const [r] = await this.db.select().from(t.oauthCode).where(eq(t.oauthCode.hash, hash)).limit(1);
    return r ?? null;
  }
}

export class D1TokenLookup implements TokenLookup {
  constructor(private readonly db: Db) {}
  async byHash(hash: string): Promise<OAuthToken | null> {
    const [r] = await this.db.select().from(t.oauthToken).where(eq(t.oauthToken.hash, hash)).limit(1);
    return r ?? null;
  }
}

/** Reads: live grants (any unrevoked token) with the app and person. */
export class D1GrantList implements GrantList {
  constructor(private readonly db: Db) {}
  async forOrg(orgId: string): Promise<Grant[]> {
    const rows = await this.db
      .select({ grantId: t.oauthToken.grantId, clientName: t.oauthClient.name, redirectUris: t.oauthClient.redirectUris, userId: t.oauthToken.userId, userName: t.user.name, email: t.user.email, connectedAt: min(t.oauthToken.createdAt), lastTokenAt: max(t.oauthToken.createdAt) })
      .from(t.oauthToken)
      .innerJoin(t.oauthClient, eq(t.oauthClient.id, t.oauthToken.clientId))
      .innerJoin(t.user, eq(t.user.id, t.oauthToken.userId))
      .where(and(eq(t.oauthToken.orgId, orgId), isNull(t.oauthToken.revokedAt)))
      .groupBy(t.oauthToken.grantId);
    return rows.map((r) => ({ grantId: r.grantId, clientName: label(r.clientName, r.redirectUris), userId: r.userId, userName: r.userName || r.email, connectedAt: new Date(r.connectedAt ?? 0), lastTokenAt: new Date(r.lastTokenAt ?? 0) }));
  }
}

function label(name: string, uris: string[]): string {
  const s = uris.join(" ");
  if (/claude\.(ai|com)/.test(s)) return "Claude";
  if (/chatgpt\.com|openai\.com/.test(s)) return "ChatGPT";
  return name;
}

export class D1ClientWriter implements ClientWriter {
  constructor(private readonly db: Db) {}
  async register(c: OAuthClient) {
    await this.db.insert(t.oauthClient).values(c);
  }
}

export class D1CodeWriter implements CodeWriter {
  constructor(private readonly db: Db) {}
  async issue(c: AuthCode) {
    await this.db.insert(t.oauthCode).values(c);
  }
  async spend(hash: string, at: Date) {
    await this.db.update(t.oauthCode).set({ usedAt: at }).where(eq(t.oauthCode.hash, hash));
  }
}

export class D1TokenWriter implements TokenWriter {
  constructor(private readonly db: Db) {}
  async issue(tokens: OAuthToken[]) {
    if (tokens.length) await this.db.insert(t.oauthToken).values(tokens);
  }
  async revoke(hash: string, at: Date) {
    await this.db.update(t.oauthToken).set({ revokedAt: at }).where(and(eq(t.oauthToken.hash, hash), isNull(t.oauthToken.revokedAt)));
  }
  async revokeGrant(orgId: string, grantId: string, at: Date) {
    await this.db.update(t.oauthToken).set({ revokedAt: at }).where(and(eq(t.oauthToken.orgId, orgId), eq(t.oauthToken.grantId, grantId), isNull(t.oauthToken.revokedAt)));
  }
}
