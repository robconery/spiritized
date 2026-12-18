import { ROLES } from "@/core/tenancy/model";
import { type ChatLine, type ChatTool, type ChatTurn, ChatUnavailable, MAX_STEPS, STANDING, historyFor, proposalLine, resultText, runsAlone, situation } from "@/core/chat/model";
import type { ChatModel } from "@/core/chat/ports";
import type { McpContext } from "../mcp/context";
import { callTool, schemaOf } from "../mcp/server";
import { TOOLS } from "../mcp/tools";

/** What the browser hears while a question is answered, one JSON object per line. */
export type ChatEvent =
  | { type: "text"; delta: string }
  | { type: "looking"; id: string; title: string }
  | { type: "looked"; id: string; ok: boolean }
  | { type: "card"; id: string; tool: string; title: string; line: string; args: Record<string, unknown> }
  | { type: "error"; message: string }
  | { type: "done" };

/** Tools the assistant gets: every MCP tool but the ones that only make sense for a script. */
const SKIP = new Set(["import_pos_sales"]);
const CHAT_TOOLS: ChatTool[] = TOOLS.filter((t) => !SKIP.has(t.name)).map((t) => ({
  name: t.name,
  description: t.readOnly ? t.description : `${t.description} (Shows the person a card to tap; nothing posts until they do.)`,
  inputSchema: schemaOf(t.name),
}));

/** The instructions for this person: the standing part first so it caches, then today. */
export function systemFor(c: McpContext): string {
  return `${STANDING}\n\n---\n\n${situation({
    company: c.org.name,
    person: c.who.name,
    role: ROLES[c.who.role].name,
    today: c.now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "Pacific/Honolulu" }),
    facilities: c.plant.facilities.map((f) => f.name),
    sample: Boolean(c.org.sample),
  })}`;
}

/**
 * Answers one question: asks the model, runs the read tools it calls, turns every other
 * tool into a card for the person to tap, and repeats until the model is done (D-026).
 */
export async function answer(c: McpContext, model: ChatModel, lines: ChatLine[], send: (e: ChatEvent) => void): Promise<void> {
  const turns: ChatTurn[] = historyFor(lines).map((l) => ({ role: l.role, blocks: [{ type: "text", text: l.text }] }));
  if (!turns.length || turns[turns.length - 1].role !== "user") {
    send({ type: "error", message: "Ask a question first." });
    return;
  }
  const system = systemFor(c);
  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const reply = await model.respond({ system, tools: CHAT_TOOLS, turns }, (delta) => send({ type: "text", delta }));
      turns.push({ role: "assistant", blocks: reply.blocks, raw: reply.raw });
      if (reply.stop === "refusal") {
        send({ type: "text", delta: "\n\nI can't help with that one. Ask me about the tanks, barrels, drafts or the books." });
        break;
      }
      if (reply.stop === "max_tokens") send({ type: "text", delta: "\n\n(That answer ran long and was cut. Ask for a narrower slice.)" });
      const calls = reply.blocks.filter((b) => b.type === "tool_use");
      if (reply.stop !== "tool_use" || !calls.length) break;
      const results = await Promise.all(
        calls.map(async (call) => {
          const tool = TOOLS.find((t) => t.name === call.name);
          if (!tool || SKIP.has(call.name)) return { type: "tool_result" as const, toolUseId: call.id, content: `No tool called ${call.name}.`, isError: true };
          if (!runsAlone(tool)) {
            send({ type: "card", id: call.id, tool: tool.name, title: tool.title, line: proposalLine(tool.title, call.input), args: call.input });
            return { type: "tool_result" as const, toolUseId: call.id, content: `Shown to ${c.who.name} as a card with a Post button. Not posted yet: tell them in one line what it will do and that it waits for their tap.` };
          }
          send({ type: "looking", id: call.id, title: tool.title });
          const r = await callTool(c, tool.name, call.input);
          send({ type: "looked", id: call.id, ok: !("error" in r) });
          return "error" in r
            ? { type: "tool_result" as const, toolUseId: call.id, content: r.error, isError: true }
            : { type: "tool_result" as const, toolUseId: call.id, content: resultText(r.out) };
        }),
      );
      turns.push({ role: "user", blocks: results });
      if (step === MAX_STEPS - 1) send({ type: "text", delta: "\n\nI looked in a lot of places for that one. Try asking about one tank, barrel or month." });
    }
    send({ type: "done" });
  } catch (err) {
    if (err instanceof ChatUnavailable) send({ type: "error", message: err.message });
    else {
      c.app.log.error("ask failed", { error: err instanceof Error ? err.message : String(err) });
      send({ type: "error", message: "Something went wrong answering that. Ask again." });
    }
  }
}
