import { hashKey } from "../access/model";
import type { SecretGen } from "../access/ports";
import type { SecretBox } from "../ai/ports";
import type { Actor } from "../floor/commands";
import type { Clock, IdGen, Logger } from "../shared/ports";
import type { MyCompanies } from "../tenancy/queries";
import { CLAIM_MS, ConnectionRefused, NeedsReconnect, PROVIDERS, type Provider, STATE_TTL_MS, TryLater, mustConnect, mustDisconnect, needsRefresh } from "./model";
import type { CheckLog, ConnectionWriter, Pause, RefreshLease, SignInLink, StateWriter, TokenDesk } from "./ports";
import type { ConnectionLookup, StateLookup } from "./queries";

/** The providers switched on by their secrets, with the environment each one talks to. */
type Desks = Partial<Record<Provider, { env: string; desk: TokenDesk & SignInLink }>>;

/** Starts a sign-in and returns the provider's address to send the person to. */
export class StartConnect {
  constructor(private readonly d: { desks: Desks; states: StateWriter; secrets: SecretGen; clock: Clock }) {}
  async execute(input: { who: Actor; provider: Provider }): Promise<string> {
    mustConnect(input.who);
    const p = this.d.desks[input.provider];
    if (!p) throw new ConnectionRefused(`${PROVIDERS[input.provider].name} isn't switched on yet.`);
    const state = this.d.secrets.next();
    await this.d.states.issue({ hash: await hashKey(state), provider: input.provider, orgId: input.who.orgId, userId: input.who.userId, expiresAt: new Date(this.d.clock.now().getTime() + STATE_TTL_MS), usedBy: null });
    return p.desk.urlFor(state);
  }
}

/**
 * Finishes a sign-in when the provider sends the person back. The state has to be one this
 * person started, unused and fresh; it says which company connects. Returns that company's id.
 */
export class FinishConnect {
  constructor(private readonly d: { desks: Desks; states: StateWriter; stateLookup: StateLookup; companies: MyCompanies; lookup: ConnectionLookup; writer: ConnectionWriter; box: SecretBox; ids: IdGen; clock: Clock; log: Logger }) {}
  async execute(input: { provider: Provider; user: { id: string; name: string }; state: string; code: string; externalId: string | null }): Promise<string> {
    const name = PROVIDERS[input.provider].name;
    const p = this.d.desks[input.provider];
    if (!p) throw new ConnectionRefused(`${name} isn't switched on yet.`);
    const now = this.d.clock.now();
    const hash = await hashKey(input.state);
    const s = await this.d.stateLookup.byHash(hash);
    const stale = `That ${name} sign-in has expired or was started somewhere else. Press Connect again.`;
    if (!s || s.provider !== input.provider || s.userId !== input.user.id || s.usedBy || s.expiresAt <= now) throw new ConnectionRefused(stale);
    const me = this.d.ids.next();
    await this.d.states.spend(hash, me);
    if ((await this.d.stateLookup.byHash(hash))?.usedBy !== me) throw new ConnectionRefused(stale);
    const company = (await this.d.companies.forUser(input.user.id)).find((c) => c.org.id === s.orgId);
    if (!company) throw new ConnectionRefused("You're not a member of that company any more.");
    mustConnect({ role: company.role });

    const t = await p.desk.exchange(input.code);
    const externalId = t.externalId ?? input.externalId;
    if (!externalId) throw new ConnectionRefused(`${name} didn't say which account to connect. Press Connect again.`);
    const holder = await this.d.lookup.holderOf(input.provider, p.env, externalId);
    if (holder && holder !== s.orgId) throw new ConnectionRefused(`That ${name} account is already connected to another company here. Disconnect it there first.`);
    const old = await this.d.lookup.forOrg(s.orgId, input.provider);
    await this.d.writer.connect({
      orgId: s.orgId,
      provider: input.provider,
      env: p.env,
      externalId,
      sealedAccess: await this.d.box.seal(t.access),
      sealedRefresh: await this.d.box.seal(t.refresh),
      expiresAt: t.expiresAt,
      refreshExpiresAt: t.refreshExpiresAt,
      broken: null,
      connectedBy: input.user.name,
      connectedAt: now,
      checkedAt: null,
      version: (old?.version ?? 0) + 1,
      claim: null,
      claimUntil: null,
    });
    if (old && old.env === p.env && old.externalId !== externalId) {
      try {
        await p.desk.revoke({ access: await this.d.box.open(old.sealedAccess), refresh: await this.d.box.open(old.sealedRefresh) });
      } catch {
        this.d.log.warn("replaced connection not revoked", { orgId: s.orgId, provider: input.provider });
      }
    }
    return s.orgId;
  }
}

/** Revokes our access at the provider and forgets the tokens. The tokens go even when the provider can't be reached. */
export class DisconnectAccount {
  constructor(private readonly d: { desks: Desks; lookup: ConnectionLookup; writer: ConnectionWriter; box: SecretBox; log: Logger }) {}
  async execute(input: { who: Actor; provider: Provider }): Promise<string> {
    mustDisconnect(input.who);
    const name = PROVIDERS[input.provider].name;
    const c = await this.d.lookup.forOrg(input.who.orgId, input.provider);
    if (!c) return `${name} is already disconnected.`;
    const p = this.d.desks[input.provider];
    let revoked = false;
    try {
      if (p && p.env === c.env) {
        await p.desk.revoke({ access: await this.d.box.open(c.sealedAccess), refresh: await this.d.box.open(c.sealedRefresh) });
        revoked = true;
      }
    } catch (err) {
      // A token the provider already refuses has nothing left to revoke.
      revoked = err instanceof NeedsReconnect;
      if (!revoked) this.d.log.warn("connection not revoked", { orgId: c.orgId, provider: c.provider });
    }
    await this.d.writer.forget(input.who.orgId, input.provider);
    return revoked ? `${name} is disconnected.` : `${name} is disconnected here, but ${name} didn't confirm it. Remove Proofline from the connected apps in your ${name} account too.`;
  }
}

/**
 * Returns an access token that works now, refreshing first when it is about to run out.
 * One request refreshes at a time: Intuit retires the old refresh token when it issues a new
 * one, so two refreshes at once could store a dead token. The others wait for the winner.
 */
export class OpenAccess {
  constructor(private readonly d: { desks: Desks; lookup: ConnectionLookup; writer: ConnectionWriter; lease: RefreshLease; box: SecretBox; ids: IdGen; clock: Clock; pause: Pause }) {}
  async execute(input: { orgId: string; provider: Provider; refused?: { token: string; again: boolean } }): Promise<string> {
    const name = PROVIDERS[input.provider].name;
    const p = this.d.desks[input.provider];
    const reconnect = `${name} is disconnected. An owner can connect it again.`;
    for (let turn = 0; turn < 12; turn++) {
      const c = await this.d.lookup.forOrg(input.orgId, input.provider);
      if (!p || !c || c.env !== p.env) throw new NeedsReconnect(reconnect);
      if (c.broken) throw new NeedsReconnect(c.broken);
      const now = this.d.clock.now();
      const current = await this.open(c.sealedAccess, input, name);
      const turnedDown = input.refused?.token === current;
      if (turnedDown && input.refused?.again) {
        const reason = `${name} no longer accepts this connection. Connect it again.`;
        await this.d.writer.markBroken(c.orgId, c.provider, reason);
        throw new NeedsReconnect(reason);
      }
      if (!turnedDown && !needsRefresh(c, now)) return current;
      const usable = !turnedDown && c.expiresAt.getTime() - now.getTime() > 60_000;

      const claim = this.d.ids.next();
      await this.d.lease.claim({ orgId: c.orgId, provider: c.provider, version: c.version, claim, now, until: new Date(now.getTime() + CLAIM_MS) });
      if ((await this.d.lookup.forOrg(c.orgId, c.provider))?.claim !== claim) {
        // Someone else is refreshing. A token with time left on it is still good; otherwise wait for theirs.
        if (usable) return current;
        await this.d.pause.wait(400);
        continue;
      }
      try {
        const t = await p.desk.refresh(await this.open(c.sealedRefresh, input, name));
        await this.d.lease.keep({ orgId: c.orgId, provider: c.provider, claim, sealedAccess: await this.d.box.seal(t.access), sealedRefresh: await this.d.box.seal(t.refresh), expiresAt: t.expiresAt, refreshExpiresAt: t.refreshExpiresAt });
        return t.access;
      } catch (err) {
        await this.d.lease.release(c.orgId, c.provider, claim);
        if (err instanceof NeedsReconnect) {
          await this.d.writer.markBroken(c.orgId, c.provider, `${name} no longer accepts this connection. Connect it again.`);
          throw new NeedsReconnect(reconnect);
        }
        if (err instanceof TryLater && usable) return current;
        throw err;
      }
    }
    throw new TryLater(`${name} is busy. Try again in a minute.`);
  }

  private async open(sealed: string, input: { orgId: string; provider: Provider }, name: string): Promise<string> {
    try {
      return await this.d.box.open(sealed);
    } catch {
      // The sealing secret changed, so nothing stored can be read any more.
      const reason = `The saved ${name} sign-in can't be read any more. Connect it again.`;
      await this.d.writer.markBroken(input.orgId, input.provider, reason);
      throw new NeedsReconnect(reason);
    }
  }
}

/** The timer's round: runs each connected company's catch-up, the longest unchecked first. One failure never stops the rest. */
export class CheckConnections {
  constructor(private readonly d: { envs: Partial<Record<Provider, string>>; lookup: ConnectionLookup; checks: CheckLog; jobs: Record<Provider, (orgId: string) => Promise<void>>; clock: Clock; log: Logger }) {}
  async execute(input: { limit: number }): Promise<void> {
    for (const c of await this.d.lookup.due(this.d.envs, input.limit)) {
      // Marked first, so a company that keeps failing can't hold up the others.
      await this.d.checks.checked(c.orgId, c.provider, this.d.clock.now());
      try {
        await this.d.jobs[c.provider](c.orgId);
      } catch (err) {
        this.d.log.warn("connection check failed", { ...c, reason: err instanceof Error ? err.message : "unknown" });
      }
    }
  }
}
