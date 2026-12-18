import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatReply } from "@/core/chat/model";
import { ChatUnavailable } from "@/core/chat/model";
import { ClaudeChat } from "./claude-chat";

/** A Messages API stream, as server-sent events, for a reply that calls one tool after a line of text. */
function sse(events: Record<string, unknown>[]) {
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
}
const toolReply = sse([
  { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 0 } } },
  { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Checking the tanks." } },
  { type: "content_block_stop", index: 0 },
  { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "toolu_1", name: "whats_where", input: {} } },
  { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"facility":"Kauai"}' } },
  { type: "content_block_stop", index: 1 },
  { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 12 } },
  { type: "message_stop" },
]);

const request = {
  system: "Standing rules\n\n---\n\nToday is Friday.",
  tools: [{ name: "whats_where", description: "Tanks", inputSchema: { type: "object", properties: {} } }],
  turns: [{ role: "user" as const, blocks: [{ type: "text" as const, text: "What's in the tanks?" }] }],
};

describe("asking Claude", () => {
  describe("given Claude answers with text and a tool call", () => {
    const fetcher = vi.fn(async () => new Response(toolReply, { status: 200, headers: { "content-type": "text/event-stream" } }));
    const streamed: string[] = [];
    let reply: ChatReply;
    let body: Record<string, unknown>;
    beforeEach(async () => {
      streamed.length = 0;
      reply = await new ClaudeChat("sk-test", fetcher as unknown as typeof fetch).respond(request, (d) => streamed.push(d));
      const init = fetcher.mock.calls.at(-1) as unknown as [string, RequestInit];
      body = JSON.parse(String(init[1].body)) as Record<string, unknown>;
    });

    it("then the text streams as it arrives", () => {
      expect(streamed.join("")).toBe("Checking the tanks.");
    });
    it("then the reply stops for the tool", () => {
      expect(reply.stop).toBe("tool_use");
    });
    it("then the tool call comes back with its input", () => {
      expect(reply.blocks[1]).toEqual({ type: "tool_use", id: "toolu_1", name: "whats_where", input: { facility: "Kauai" } });
    });
    it("then it asks Claude Opus 5.5", () => {
      expect(body.model).toBe("claude-opus-5-5");
    });
    it("then a declined request falls back on the server", () => {
      expect(body.fallbacks).toBe("default");
    });
    it("then the standing instructions are cached", () => {
      expect((body.system as { cache_control?: unknown }[])[0].cache_control).toEqual({ type: "ephemeral" });
    });
    it("then the tool list is cached", () => {
      expect((body.tools as { cache_control?: unknown }[]).at(-1)?.cache_control).toEqual({ type: "ephemeral" });
    });
  });

  describe("given Claude refuses the key", () => {
    it("then Ask says the key was refused", async () => {
      const fetcher = vi.fn(async () => new Response('{"type":"error","error":{"type":"authentication_error","message":"bad key"}}', { status: 401, headers: { "content-type": "application/json" } }));
      await expect(new ClaudeChat("sk-bad", fetcher as unknown as typeof fetch).respond(request, () => {})).rejects.toBeInstanceOf(ChatUnavailable);
    });
  });
});
