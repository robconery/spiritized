import type { Actor } from "../floor/commands";
import type { Clock, IdGen } from "../shared/ports";
import { must } from "../tenancy/model";
import { KEY_PREFIX, KeyNotFound, cleanKeyName, hashKey } from "./model";
import type { KeyWriter, SecretGen } from "./ports";
import type { KeyList } from "./queries";

/** Makes an API key that acts as the person who made it. Returns the key, which is shown once. */
export class CreateApiKey {
  constructor(private readonly d: { keys: KeyWriter; ids: IdGen; secrets: SecretGen; clock: Clock }) {}
  async execute(input: { who: Actor; name: string }): Promise<string> {
    must(input.who.role, "log");
    const name = cleanKeyName(input.name);
    const key = `${KEY_PREFIX}${this.d.secrets.next()}`;
    await this.d.keys.add({ id: this.d.ids.next(), orgId: input.who.orgId, userId: input.who.userId, name, prefix: key.slice(0, KEY_PREFIX.length + 6), hash: await hashKey(key), createdAt: this.d.clock.now(), lastUsedAt: null, revokedAt: null });
    return key;
  }
}

/** Revokes a key. People revoke their own; an owner can revoke anyone's in the company. */
export class RevokeApiKey {
  constructor(private readonly d: { keys: KeyWriter; list: KeyList; clock: Clock }) {}
  async execute(input: { who: Actor; id: string }): Promise<void> {
    const key = (await this.d.list.forOrg(input.who.orgId)).find((k) => k.id === input.id);
    if (!key) throw new KeyNotFound("That key wasn't found.");
    if (key.userId !== input.who.userId) must(input.who.role, "team");
    await this.d.keys.revoke(input.who.orgId, key.id, this.d.clock.now());
  }
}
