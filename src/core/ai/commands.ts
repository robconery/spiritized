import type { Actor } from "../floor/commands";
import type { Clock } from "../shared/ports";
import { must } from "../tenancy/model";
import { AI_PROVIDERS, type AiProvider, KeyRejected, cleanAiKey, keyHint } from "./model";
import type { AiKeyWriter, KeyCheck, SecretBox } from "./ports";
import type { AiConnections } from "./queries";

/** Connects a company's own Claude or ChatGPT account for Ask. Checks the key works, then stores it sealed. */
export class ConnectAi {
  constructor(private readonly d: { keys: AiKeyWriter; list: AiConnections; box: SecretBox; check: KeyCheck; clock: Clock }) {}
  async execute(input: { who: Actor; provider: AiProvider; key: string }): Promise<void> {
    must(input.who.role, "setup");
    const key = cleanAiKey(input.provider, input.key);
    const p = AI_PROVIDERS[input.provider];
    const verdict = await this.d.check.works(input.provider, key);
    if (verdict === "rejected") throw new KeyRejected(`${p.maker} didn't accept that key. Check it's active and has credit, then paste it again.`);
    if (verdict === "unreachable") throw new KeyRejected(`Couldn't reach ${p.maker} to check the key. Try again in a minute.`);
    const others = (await this.d.list.forOrg(input.who.orgId)).filter((c) => c.provider !== input.provider);
    await this.d.keys.connect({ orgId: input.who.orgId, provider: input.provider, sealed: await this.d.box.seal(key), hint: keyHint(key), addedBy: input.who.name, addedAt: this.d.clock.now(), active: !others.some((c) => c.active) });
  }
}

/** Forgets a company's key. If it was the one Ask used, the other connection (if any) takes over. */
export class DisconnectAi {
  constructor(private readonly d: { keys: AiKeyWriter; list: AiConnections }) {}
  async execute(input: { who: Actor; provider: AiProvider }): Promise<void> {
    must(input.who.role, "setup");
    const conns = await this.d.list.forOrg(input.who.orgId);
    const gone = conns.find((c) => c.provider === input.provider);
    await this.d.keys.remove(input.who.orgId, input.provider);
    const next = conns.find((c) => c.provider !== input.provider);
    if (gone?.active && next) await this.d.keys.choose(input.who.orgId, next.provider);
  }
}

/** Picks which connected account Ask uses. */
export class ChooseAi {
  constructor(private readonly d: { keys: AiKeyWriter; list: AiConnections }) {}
  async execute(input: { who: Actor; provider: AiProvider }): Promise<void> {
    must(input.who.role, "setup");
    if (!(await this.d.list.forOrg(input.who.orgId)).some((c) => c.provider === input.provider)) throw new KeyRejected(`Connect ${AI_PROVIDERS[input.provider].name} first.`);
    await this.d.keys.choose(input.who.orgId, input.provider);
  }
}
