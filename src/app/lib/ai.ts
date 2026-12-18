import { cache } from "react";
import { AI_PROVIDERS, askIsOn, hasAi } from "@/core/ai/model";
import { wire } from "@/wiring";
import type { MemberContext } from "./company";

/**
 * What AI this person has hooked up to Proofline (D-035), once per request.
 * `ask`: Ask has a model behind it, so it shows. `connected`: Ask is on, or their own
 * assistant is connected with the connector. Until `connected`, every app page says so.
 */
export const aiStatus = cache(async (m: MemberContext) => {
  const app = wire();
  const [chat, grants, keys] = await Promise.all([app.chatFor(m.org.id), app.grantList.forOrg(m.org.id), app.keyList.forOrg(m.org.id)]);
  const mine = { grants: grants.filter((g) => g.userId === m.user.id).length, usedKeys: keys.filter((k) => k.userId === m.user.id && !k.revokedAt && k.lastUsedAt).length };
  return {
    source: chat.source,
    provider: chat.provider ? AI_PROVIDERS[chat.provider].name : null,
    ask: askIsOn(chat.source),
    connected: hasAi({ ask: chat.source, ...mine }),
  };
});
