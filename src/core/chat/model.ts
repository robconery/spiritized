/**
 * Ask: chat with your distillery (D-026). The assistant reads the ledger through the
 * same tools the MCP server offers. It never writes on its own: a tool that would
 * change anything comes back as a card the person taps to post (agents propose,
 * people approve). Numbers in an answer come from a tool result, never model arithmetic.
 */

/** A tool the assistant may call, in a provider-neutral shape. */
export type ChatTool = { name: string; description: string; inputSchema: Record<string, unknown> };

export type ChatBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; toolUseId: string; content: string; isError?: boolean };

/** One turn. `raw` is the model's own reply, passed back unchanged inside one question. */
export type ChatTurn = { role: "user" | "assistant"; blocks: ChatBlock[]; raw?: unknown };

export type ChatRequest = { system: string; tools: ChatTool[]; turns: ChatTurn[] };

export type ChatStop = "end" | "tool_use" | "refusal" | "max_tokens";
export type ChatReply = { blocks: ChatBlock[]; stop: ChatStop; raw?: unknown };

/** A line of the conversation as the browser keeps it: text only. */
export type ChatLine = { role: "user" | "assistant"; text: string };

/** How many model calls one question may take before it stops and says so. */
export const MAX_STEPS = 8;
/** Longest tool result handed to the model, in characters. */
export const MAX_RESULT = 24_000;
/** Turns of earlier conversation kept for context. */
export const KEEP_LINES = 16;
export const MAX_QUESTION = 2_000;

export class ChatUnavailable extends Error {}

/**
 * Whether the assistant may run a tool by itself. Only read-only tools run; every
 * other tool becomes a proposal card, whatever the model asks.
 */
export function runsAlone(tool: { readOnly?: boolean } | undefined): boolean {
  return Boolean(tool?.readOnly);
}

/** The earlier conversation the model sees: the last lines, starting with a question, trimmed and non-empty. */
export function historyFor(lines: ChatLine[]): ChatLine[] {
  const kept = lines
    .filter((l) => (l.role === "user" || l.role === "assistant") && typeof l.text === "string" && l.text.trim())
    .map((l) => ({ role: l.role, text: l.text.trim().slice(0, MAX_QUESTION * 4) }))
    .slice(-KEEP_LINES);
  while (kept.length && kept[0].role !== "user") kept.shift();
  return kept;
}

/** A tool result as text for the model, cut to a size it can read. */
export function resultText(out: unknown): string {
  const text = typeof out === "string" ? out : JSON.stringify(out);
  return text.length > MAX_RESULT ? `${text.slice(0, MAX_RESULT)}… (cut: ask for a narrower list)` : text;
}

/** The fixed part of the instructions: the same for everyone, so it caches. */
export const STANDING = `You are Proofline's assistant inside a craft distillery's own records. You answer the people who run it: the distiller on the floor (often on a phone, hands busy) and the back office (books, TTB reports, invoices).

How to answer
- Lead with the answer in one or two plain sentences, then the detail. Short. No preamble, no "Great question".
- Every number you give comes from a tool result in this conversation. Never add, subtract or convert numbers yourself; if a total is not in a result, say which tool would show it or give the parts.
- Use the distillery's own words: proof gallons (PG), wine gallons, proof, fermenter names like FV-2, barrel numbers. Round PG to one decimal in prose.
- When a list helps, use a short markdown list or a small table (at most 8 rows; say how many more there are).
- If you are not sure which tank, barrel or month someone means, look first (whats_where, list_barrels), then ask one short question.
- Dates: today is given below. Say "Nov 14", not ISO dates, in prose.

Changing things
- You can propose entries: readings, mashes, still runs, fills, regauges, dumps, bottling, removals, losses, undoing an entry, approving or sending back a draft, invoices, setup.
- When you call a tool that changes anything, it is NOT posted. The person sees a card and taps Post. Say in one line what the card will do and that it is waiting for their tap. Never say it is done.
- Only propose what they asked for. One card per change. Ask for anything missing (a proof, a receiver) instead of guessing.
- Nothing here files with TTB, sends email or moves money.

Tone: a sharp, friendly cellar hand who knows the books. Plain words.`;

/** The part of the instructions about who is asking, today. */
export function situation(s: { company: string; person: string; role: string; today: string; facilities: string[]; sample: boolean }): string {
  return [
    `Company: ${s.company}${s.sample ? " (sample data for trying the app)" : ""}.`,
    `Facilities: ${s.facilities.join(", ") || "none yet"}.`,
    `You are talking with ${s.person}, whose role is ${s.role}. Their role decides what they may post; if a card is refused, say why in one line.`,
    `Today is ${s.today} (Hawaiʻi time).`,
  ].join("\n");
}

/** A tool call in words, for the card: "Log a fermenter reading · FV-2 · gravity 1.01 · temp 82 °F". */
export function proposalLine(title: string, args: Record<string, unknown>): string {
  const label: Record<string, string> = { tempF: "temp", proofGallons: "PG", wineGallons: "WG", draftId: "draft", entryId: "entry" };
  const unit: Record<string, string> = { tempF: " °F", gallons: " gal", wineGallons: " gal", proofGallons: " PG" };
  const parts: string[] = [];
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null || v === "" || typeof v === "object") continue;
    if (["vessel", "barrel", "still", "receiver", "fromVessel", "customer", "facility", "spirit"].includes(k)) parts.push(String(v));
    else parts.push(`${label[k] ?? k.replace(/([A-Z])/g, " $1").toLowerCase()} ${v}${unit[k] ?? ""}`);
  }
  return [title, ...parts].join(" · ");
}

export type StarterFacts = {
  fermenting: { vessel: string; day: number }[];
  barrelsAging: number;
  oldestBarrel: string | null;
  draftsWaiting: number;
  firstVessel: string | null;
  canClose: boolean;
};

/**
 * Four questions to start with, written from this distillery's own tanks and drafts
 * so the empty screen already shows what it can answer.
 */
export function starterQuestions(f: StarterFacts): string[] {
  const out: string[] = [];
  const busy = [...f.fermenting].sort((a, b) => b.day - a.day)[0];
  if (busy) out.push(`How's ${busy.vessel} doing?`);
  else if (f.firstVessel) out.push(`What's in ${f.firstVessel}?`);
  out.push("What's in every tank right now?");
  if (f.draftsWaiting) out.push(`What are the ${f.draftsWaiting === 1 ? "draft" : `${f.draftsWaiting} drafts`} waiting for me?`);
  if (f.barrelsAging) out.push(f.oldestBarrel ? `Which barrels are oldest, and how much PG is in them?` : "How much proof gallons is aging?");
  if (f.canClose) out.push("What's still blocking this month's close?");
  out.push("How many bottles do we have on hand?");
  return [...new Set(out)].slice(0, 4);
}
