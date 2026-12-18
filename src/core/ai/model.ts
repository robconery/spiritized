/**
 * Each company brings its own AI account for Ask (D-028): a Claude or ChatGPT key, stored
 * sealed, used only for that company's questions, billed to that account. Neither provider
 * offers hosted web apps a sign-in that hands back a key, so the key is pasted once.
 */
export const AI_PROVIDERS = {
  anthropic: { name: "Claude", maker: "Anthropic", keyUrl: "https://platform.claude.com/settings/keys", prefix: "sk-ant-", example: "sk-ant-api03-…" },
  openai: { name: "ChatGPT", maker: "OpenAI", keyUrl: "https://platform.openai.com/api-keys", prefix: "sk-", example: "sk-proj-…" },
} as const;

export type AiProvider = keyof typeof AI_PROVIDERS;
export const isProvider = (p: string): p is AiProvider => p in AI_PROVIDERS;

/** A stored connection. `sealed` is the key encrypted; it never leaves the server. */
export type AiConnection = { orgId: string; provider: AiProvider; sealed: string; hint: string; addedBy: string; addedAt: Date; active: boolean };

export class KeyRejected extends Error {}

/** Trims a pasted key and checks it looks like this provider's. Returns the clean key. */
export function cleanAiKey(provider: AiProvider, raw: string): string {
  const key = raw.trim().replace(/^["']|["']$/g, "").replace(/^Bearer\s+/i, "");
  const p = AI_PROVIDERS[provider];
  if (!key) throw new KeyRejected(`Paste your ${p.name} key.`);
  if (/\s/.test(key) || key.length < 20 || key.length > 400) throw new KeyRejected(`That doesn't look like a ${p.maker} key. It starts with ${p.prefix} and has no spaces.`);
  if (provider === "openai" && key.startsWith("sk-ant-")) throw new KeyRejected("That's a Claude key. Paste it in the Claude box.");
  if (!key.startsWith(p.prefix)) throw new KeyRejected(`That doesn't look like a ${p.maker} key. ${p.maker} keys start with ${p.prefix}.`);
  return key;
}

/** What the page shows of a key: its last four characters. */
export const keyHint = (key: string) => `…${key.slice(-4)}`;

/** Which connection Ask uses: the one marked active, else the first. */
export function activeOf<T extends { active: boolean }>(conns: T[]): T | null {
  return conns.find((c) => c.active) ?? conns[0] ?? null;
}
