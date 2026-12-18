import Anthropic from "@anthropic-ai/sdk";
import type { ChatBlock, ChatReply, ChatRequest, ChatStop, ChatTurn } from "@/core/chat/model";
import { ChatUnavailable } from "@/core/chat/model";
import type { ChatModel } from "@/core/chat/ports";

type Param = Anthropic.Beta.BetaMessageParam;

const MODEL = "claude-opus-5-5";

/**
 * Ask's model: Claude Opus 5.5 over the Messages API, streamed. Adaptive thinking is always
 * on for this model; effort is low because answers are lookups and people are waiting on a
 * phone. Server-side fallback covers a declined request. Tools and the standing instructions
 * are cached; the model's own reply (with its thinking) goes back unchanged within a question.
 */
export class ClaudeChat implements ChatModel {
  private readonly client: Anthropic;
  constructor(apiKey: string, fetcher?: typeof fetch) {
    this.client = new Anthropic({ apiKey, maxRetries: 2, timeout: 90_000, ...(fetcher ? { fetch: fetcher } : {}) });
  }

  async respond(req: ChatRequest, onText: (delta: string) => void): Promise<ChatReply> {
    const [standing, ...rest] = req.system.split("\n\n---\n\n");
    const tools: Anthropic.Beta.BetaTool[] = req.tools.map((t, n) => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema as Anthropic.Beta.BetaTool.InputSchema,
      ...(n === req.tools.length - 1 ? { cache_control: { type: "ephemeral" as const } } : {}),
    }));
    try {
      const stream = this.client.beta.messages.stream({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: [{ type: "text", text: standing, cache_control: { type: "ephemeral" } }, ...rest.map((text) => ({ type: "text" as const, text }))],
        tools,
        messages: req.turns.map(toParam),
      } as Anthropic.Beta.MessageCreateParamsStreaming);
      stream.on("text", (delta) => onText(delta));
      const msg = await stream.finalMessage();
      return { blocks: msg.content.flatMap(fromBlock), stop: stopOf(msg.stop_reason), raw: msg.content };
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) throw new ChatUnavailable("Anthropic refused this Claude key. An owner can reconnect Claude on the Connect page.");
      if (err instanceof Anthropic.RateLimitError) throw new ChatUnavailable("Claude is busy or the account is out of credit. Try again shortly.");
      if (err instanceof Anthropic.APIConnectionError) throw new ChatUnavailable("Couldn't reach Claude. Check the connection and ask again.");
      if (err instanceof Anthropic.APIError) throw new ChatUnavailable(`Claude couldn't answer (${err.status ?? "error"}). Ask again.`);
      throw err;
    }
  }
}

function toParam(t: ChatTurn): Param {
  if (t.role === "assistant" && t.raw) return { role: "assistant", content: t.raw as Anthropic.Beta.BetaContentBlockParam[] };
  return {
    role: t.role,
    content: t.blocks.map((b): Anthropic.Beta.BetaContentBlockParam => {
      if (b.type === "text") return { type: "text", text: b.text };
      if (b.type === "tool_use") return { type: "tool_use", id: b.id, name: b.name, input: b.input };
      return { type: "tool_result", tool_use_id: b.toolUseId, content: b.content, is_error: b.isError };
    }),
  };
}

function fromBlock(b: Anthropic.Beta.BetaContentBlock): ChatBlock[] {
  if (b.type === "text") return [{ type: "text", text: b.text }];
  if (b.type === "tool_use") return [{ type: "tool_use", id: b.id, name: b.name, input: (b.input ?? {}) as Record<string, unknown> }];
  return [];
}

function stopOf(s: string | null): ChatStop {
  if (s === "tool_use") return "tool_use";
  if (s === "refusal") return "refusal";
  if (s === "max_tokens") return "max_tokens";
  return "end";
}
