import OpenAI from "openai";
import type { ChatBlock, ChatReply, ChatRequest, ChatTurn } from "@/core/chat/model";
import { ChatUnavailable } from "@/core/chat/model";
import type { ChatModel } from "@/core/chat/ports";

type Item = OpenAI.Responses.ResponseInputItem;

const MODEL = "gpt-6.2-sol";

/**
 * Ask on a company's own ChatGPT (OpenAI) account (D-028), over the Responses API, streamed.
 * Nothing is stored at OpenAI (`store: false`); the model's own output items, reasoning
 * included (encrypted), go back unchanged within one question.
 */
export class OpenAiChat implements ChatModel {
  private readonly client: OpenAI;
  constructor(apiKey: string, fetcher?: typeof fetch) {
    this.client = new OpenAI({ apiKey, maxRetries: 2, timeout: 90_000, ...(fetcher ? { fetch: fetcher } : {}) });
  }

  async respond(req: ChatRequest, onText: (delta: string) => void): Promise<ChatReply> {
    try {
      const stream = await this.client.responses.create({
        model: MODEL,
        instructions: req.system.replace("\n\n---\n\n", "\n\n"),
        input: req.turns.flatMap(toItems),
        tools: req.tools.map((t) => ({ type: "function" as const, name: t.name, description: t.description, parameters: t.inputSchema, strict: false })),
        reasoning: { effort: "low" },
        store: false,
        include: ["reasoning.encrypted_content"],
        stream: true,
      });
      let final: OpenAI.Responses.Response | null = null;
      for await (const e of stream) {
        if (e.type === "response.output_text.delta") onText(e.delta);
        else if (e.type === "response.completed" || e.type === "response.incomplete") final = e.response;
        else if (e.type === "response.failed") throw new ChatUnavailable(`ChatGPT couldn't answer: ${e.response.error?.message ?? "it stopped"}. Ask again.`);
      }
      if (!final) throw new ChatUnavailable("ChatGPT stopped before answering. Ask again.");
      const blocks: ChatBlock[] = final.output.flatMap((o): ChatBlock[] => {
        if (o.type === "message") return o.content.flatMap((c) => (c.type === "output_text" ? [{ type: "text" as const, text: c.text }] : []));
        if (o.type === "function_call") return [{ type: "tool_use", id: o.call_id, name: o.name, input: parseArgs(o.arguments) }];
        return [];
      });
      const calls = blocks.some((b) => b.type === "tool_use");
      return { blocks, stop: calls ? "tool_use" : final.status === "incomplete" ? "max_tokens" : "end", raw: final.output };
    } catch (err) {
      if (err instanceof ChatUnavailable) throw err;
      if (err instanceof OpenAI.AuthenticationError) throw new ChatUnavailable("OpenAI refused this company's key. An owner can reconnect ChatGPT on the Connect page.");
      if (err instanceof OpenAI.RateLimitError) throw new ChatUnavailable("ChatGPT is busy or the account is out of credit. Try again shortly.");
      if (err instanceof OpenAI.APIConnectionError) throw new ChatUnavailable("Couldn't reach ChatGPT. Check the connection and ask again.");
      if (err instanceof OpenAI.APIError) throw new ChatUnavailable(`ChatGPT couldn't answer (${err.status ?? "error"}). Ask again.`);
      throw err;
    }
  }
}

function toItems(t: ChatTurn): Item[] {
  if (t.role === "assistant" && Array.isArray(t.raw)) return t.raw as Item[];
  return t.blocks.flatMap((b): Item[] => {
    if (b.type === "text") return [{ role: t.role, content: b.text }];
    if (b.type === "tool_result") return [{ type: "function_call_output", call_id: b.toolUseId, output: b.content }];
    return [{ type: "function_call", call_id: b.id, name: b.name, arguments: JSON.stringify(b.input) }];
  });
}

function parseArgs(s: string): Record<string, unknown> {
  try {
    const v = JSON.parse(s || "{}") as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
