import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { AiProvider } from "@/core/ai/model";
import type { KeyCheck } from "@/core/ai/ports";

/** Checks a key by listing models, which costs nothing. */
export class ProviderKeyCheck implements KeyCheck {
  constructor(private readonly fetcher?: typeof fetch) {}

  async works(provider: AiProvider, key: string): Promise<"ok" | "rejected" | "unreachable"> {
    const f = this.fetcher ? { fetch: this.fetcher } : {};
    try {
      if (provider === "anthropic") await new Anthropic({ apiKey: key, maxRetries: 1, timeout: 15_000, ...f }).models.list({ limit: 1 });
      else await new OpenAI({ apiKey: key, maxRetries: 1, timeout: 15_000, ...f }).models.list();
      return "ok";
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return "rejected";
      if (err instanceof OpenAI.AuthenticationError || err instanceof OpenAI.PermissionDeniedError) return "rejected";
      return "unreachable";
    }
  }
}
