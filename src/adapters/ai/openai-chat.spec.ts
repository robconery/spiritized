import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatReply } from "@/core/chat/model";
import { OpenAiChat } from "./openai-chat";

const response = (status: string, output: unknown[]) => ({ id: "resp_1", object: "response", created_at: 1, status, model: "gpt-6.2-sol", output, error: null });
const sse = (events: Record<string, unknown>[]) => events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
const call = { type: "function_call", id: "fc_1", call_id: "call_1", name: "list_barrels", arguments: '{"limit":5}', status: "completed" };
const stream = sse([
  { type: "response.created", sequence_number: 0, response: response("in_progress", []) },
  { type: "response.output_text.delta", sequence_number: 1, item_id: "m1", output_index: 0, content_index: 0, delta: "Looking at barrels." },
  { type: "response.completed", sequence_number: 2, response: response("completed", [{ type: "message", id: "m1", role: "assistant", status: "completed", content: [{ type: "output_text", text: "Looking at barrels.", annotations: [] }] }, call]) },
]);

const request = {
  system: "Standing\n\n---\n\nToday",
  tools: [{ name: "list_barrels", description: "Barrels", inputSchema: { type: "object", properties: {} } }],
  turns: [{ role: "user" as const, blocks: [{ type: "text" as const, text: "Oldest barrels?" }] }],
};

describe("asking ChatGPT", () => {
  describe("given it answers with text and a function call", () => {
    const fetcher = vi.fn(async () => new Response(stream, { status: 200, headers: { "content-type": "text/event-stream" } }));
    const streamed: string[] = [];
    let reply: ChatReply;
    let body: Record<string, unknown>;
    beforeEach(async () => {
      streamed.length = 0;
      reply = await new OpenAiChat("sk-test", fetcher as unknown as typeof fetch).respond(request, (d) => streamed.push(d));
      const init = fetcher.mock.calls.at(-1) as unknown as [string, RequestInit];
      body = JSON.parse(String(init[1].body)) as Record<string, unknown>;
    });
    it("then the text streams", () => {
      expect(streamed.join("")).toBe("Looking at barrels.");
    });
    it("then the function call comes back as a tool call", () => {
      expect(reply.blocks[1]).toEqual({ type: "tool_use", id: "call_1", name: "list_barrels", input: { limit: 5 } });
    });
    it("then the reply stops for the tool", () => {
      expect(reply.stop).toBe("tool_use");
    });
    it("then nothing is stored at OpenAI", () => {
      expect(body.store).toBe(false);
    });
  });
});
