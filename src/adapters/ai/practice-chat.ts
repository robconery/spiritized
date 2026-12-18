import type { ChatBlock, ChatReply, ChatRequest } from "@/core/chat/model";
import type { ChatModel } from "@/core/chat/ports";
import { parseReading } from "@/core/floor/model";

/**
 * Null Object for Ask when there is no ANTHROPIC_API_KEY: a small rule-based stand-in that
 * picks one read tool by keyword (or proposes a reading it can parse), then words the result.
 * It goes through the same loop, tools and cards as Claude, so the screen can be tried in dev.
 */
export class PracticeChat implements ChatModel {
  async respond(req: ChatRequest, onText: (delta: string) => void): Promise<ChatReply> {
    const last = req.turns[req.turns.length - 1];
    const results = last?.blocks.filter((b) => b.type === "tool_result") ?? [];
    if (results.length) {
      const asked = req.turns[req.turns.length - 2]?.blocks.find((b) => b.type === "tool_use");
      const text = asked && asked.type === "tool_use" ? word(asked.name, results[0].type === "tool_result" ? results[0] : null) : "Done.";
      await say(text, onText);
      return { blocks: [{ type: "text", text }], stop: "end" };
    }
    const question = last?.blocks.find((b) => b.type === "text");
    const q = question && question.type === "text" ? question.text : "";
    const call = pick(q);
    return { blocks: [call], stop: "tool_use" };
  }
}

function pick(q: string): ChatBlock {
  const t = q.toLowerCase();
  const id = `practice_${Math.random().toString(36).slice(2, 10)}`;
  const r = parseReading(q);
  if (r.vessel && (r.gravity !== null || r.tempF !== null || r.ph !== null)) {
    const input: Record<string, unknown> = { vessel: r.vessel.toUpperCase().replace(/\s+/, "-").replace(/^FERMENTER-?/, "FV-") };
    if (r.gravity !== null) input.gravity = r.gravity;
    if (r.tempF !== null) input.tempF = r.tempF;
    if (r.ph !== null) input.ph = r.ph;
    return { type: "tool_use", id, name: "log_reading", input };
  }
  const route: [RegExp, string, Record<string, unknown>][] = [
    [/draft|inbox|approve|waiting/, "list_drafts", {}],
    [/barrel|rickhouse|aging|oldest/, "list_barrels", { limit: 8 }],
    [/close|month|report|ttb|5110/, "get_month", {}],
    [/invoice|owe|paid|overdue/, "list_invoices", {}],
    [/bottle|case|stock|on hand/, "stock_on_hand", {}],
    [/tank|fermenter|fv|still|receiver|what'?s in|doing/, "whats_where", {}],
  ];
  const hit = route.find(([re]) => re.test(t));
  return { type: "tool_use", id, name: hit?.[1] ?? "get_company", input: hit?.[2] ?? {} };
}

async function say(text: string, onText: (d: string) => void) {
  for (const piece of text.match(/\S+\s*/g) ?? [text]) {
    onText(piece);
    await new Promise((r) => setTimeout(r, 12));
  }
}

const pg = (n: number) => `${Math.round(n * 10) / 10} PG`;

function word(tool: string, result: { content: string; isError?: boolean } | null): string {
  if (!result) return "Done.";
  if (result.isError) return result.content;
  if (tool === "log_reading") return "That reading is on a card below. Tap **Post** to log it.";
  let data: unknown;
  try {
    data = JSON.parse(result.content);
  } catch {
    return result.content;
  }
  const d = data as Record<string, unknown> & unknown[];
  switch (tool) {
    case "whats_where": {
      const vs = (d.vessels as { name: string; wineGallons: number; proofGallons: number; batch: { spirit: string; day: number; lastReading?: { gravity?: number } | null } | null }[]) ?? [];
      const full = vs.filter((v) => v.wineGallons > 0 || v.batch);
      const rick = d.rickhouse as { barrelsAging: number; proofGallons: number };
      const lines = full.map((v) => (v.batch ? `- **${v.name}**: ${v.batch.spirit}, day ${v.batch.day}${v.batch.lastReading?.gravity ? `, last gravity ${v.batch.lastReading.gravity}` : ""}` : `- **${v.name}**: ${v.wineGallons} gal, ${pg(v.proofGallons)}`));
      return [`${full.length} of ${vs.length} vessels at ${d.facility} have something in them.`, "", ...lines, "", `The rickhouse holds ${rick.barrelsAging} barrels aging, ${pg(rick.proofGallons)}.`].join("\n");
    }
    case "list_barrels": {
      const bs = (d.barrels as { number: string; spirit: string; ageDays: number; proofGallons: number; rack: string | null }[]) ?? [];
      const old = [...bs].sort((a, b) => b.ageDays - a.ageDays).slice(0, 5);
      return [`${d.count} barrels aging. The oldest:`, "", "| Barrel | Spirit | Age | PG |", "|---|---|---|---|", ...old.map((b) => `| ${b.number} | ${b.spirit} | ${Math.floor(b.ageDays / 30)} mo | ${Math.round(b.proofGallons * 10) / 10} |`)].join("\n");
    }
    case "list_drafts": {
      const ds = (Array.isArray(d) ? d : []) as { title: string; agent: string; flagged?: boolean }[];
      if (!ds.length) return "Nothing waiting. The inbox is clear.";
      return [`${ds.length} draft${ds.length === 1 ? "" : "s"} waiting for you:`, "", ...ds.slice(0, 8).map((x) => `- ${x.title}${x.flagged ? " (flagged)" : ""}`), "", "Open the Inbox to approve them."].join("\n");
    }
    case "get_month": {
      const blockers = (d.blockers as string[]) ?? [];
      return blockers.length ? [`${d.month} can't close yet:`, "", ...blockers.map((b) => `- ${b}`)].join("\n") : `${d.month} is ${d.status}. Nothing blocks the close.`;
    }
    case "list_invoices": {
      const is = (Array.isArray(d) ? d : []) as { number: string; customer: string; status: string; total: number }[];
      const open = is.filter((i) => i.status === "issued" || i.status === "overdue");
      return open.length ? [`${open.length} invoice${open.length === 1 ? "" : "s"} unpaid:`, "", ...open.slice(0, 8).map((i) => `- ${i.number}, ${i.customer}: $${i.total.toFixed(2)}${i.status === "overdue" ? " (overdue)" : ""}`)].join("\n") : "Every issued invoice is paid.";
    }
    case "stock_on_hand": {
      const rows = (Array.isArray(d) ? d : []) as { product: string; bottles: number; facility: string }[];
      return rows.length ? ["Bottles on hand:", "", ...rows.map((r) => `- ${r.product} at ${r.facility}: ${r.bottles}`)].join("\n") : "No bottled stock on hand.";
    }
    default: {
      const c = d as unknown as { company?: string; draftsWaiting?: number; facilities?: { name: string }[] };
      return `You're in ${c.company}, with ${c.facilities?.length ?? 0} facilit${c.facilities?.length === 1 ? "y" : "ies"} and ${c.draftsWaiting ?? 0} drafts waiting. In practice mode I answer about tanks, barrels, drafts, the month, invoices and bottles. Add a Claude key for anything else.`;
    }
  }
}
