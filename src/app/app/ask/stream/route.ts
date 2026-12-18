import { z } from "zod";
import { requireMember } from "@/app/lib/company";
import { type ChatEvent, answer } from "@/app/lib/chat/run";
import { contextForMember } from "@/app/lib/mcp/context";
import { MAX_QUESTION } from "@/core/chat/model";
import { wire } from "@/wiring";

const Body = z.object({ lines: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(MAX_QUESTION * 4) })).min(1).max(60) });

/**
 * Ask's answer stream (D-026): newline-delimited JSON events while the assistant looks
 * things up and writes. A route handler rather than a server action, because it streams.
 * Signed-in members only; the tools run as them, in their company, with their role.
 */
export async function POST(req: Request) {
  const m = await requireMember();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send the conversation as lines." }, { status: 400 });
  const last = parsed.data.lines[parsed.data.lines.length - 1];
  if (last.role !== "user" || !last.text.trim() || last.text.length > MAX_QUESTION) return Response.json({ error: "Ask a question of up to 2,000 characters." }, { status: 400 });
  const c = await contextForMember(m);
  const { model } = await wire().chatFor(m.org.id);
  if (!model) return Response.json({ error: "Connect Claude or ChatGPT on Connect AI to use Ask." }, { status: 403 });
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const send = (e: ChatEvent) => ctrl.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
      await answer(c, model, parsed.data.lines, send);
      ctrl.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
