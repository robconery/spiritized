/**
 * A small MCP server over Streamable HTTP (JSON responses, no streaming), written
 * by hand so it runs on Workers with no Node transport. Spec: modelcontextprotocol.io.
 */
import { z } from "zod";
import { CannotClose } from "@/core/close/model";
import { DraftNotPending } from "@/core/agents/model";
import { InvalidEntry, NotYours, PeriodClosed } from "@/core/ledger/model";
import { InvoiceLocked } from "@/core/sales/model";
import { NotAllowed, ReadOnlyCompany } from "@/core/tenancy/model";
import { KeyNotFound } from "@/core/access/model";
import type { McpContext } from "./context";
import { TOOLS } from "./tools";

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const KNOWN = [InvalidEntry, PeriodClosed, NotYours, NotAllowed, ReadOnlyCompany, CannotClose, DraftNotPending, InvoiceLocked, KeyNotFound];

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };
type Reply = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const schemas = new Map(TOOLS.map((t) => [t.name, z.toJSONSchema(t.input, { io: "input" })]));

export async function handle(msg: Rpc, c: McpContext, appName: string): Promise<Reply | null> {
  const id = msg.id ?? null;
  const ok = (result: unknown): Reply => ({ jsonrpc: "2.0", id, result });
  const fail = (code: number, message: string): Reply => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (msg.id === undefined) return null; // a notification: nothing to answer

  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return ok({
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: appName.toLowerCase(), title: appName, version: "0.9.0" },
        instructions: `You are connected to ${c.org.name} as ${c.who.name}. Call get_company first. Entries post to the distillery's ledger at once; agent drafts post only when approved. Nothing here files with TTB or pays anything.`,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({
        tools: TOOLS.map((t) => ({
          name: t.name,
          title: t.title,
          description: t.description,
          inputSchema: schemas.get(t.name),
          annotations: { title: t.title, readOnlyHint: Boolean(t.readOnly), destructiveHint: ["undo_entry", "void_invoice", "close_month"].includes(t.name), openWorldHint: false },
        })),
      });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      if (!TOOLS.some((x) => x.name === name)) return fail(-32602, `Unknown tool: ${name}`);
      const r = await callTool(c, name, msg.params?.arguments ?? {});
      if ("error" in r) return ok(errorResult(r.error));
      const structured = r.out && typeof r.out === "object" && !Array.isArray(r.out) ? r.out : { items: r.out };
      return ok({ content: [{ type: "text", text: JSON.stringify(r.out, null, 1) }], structuredContent: structured });
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

/**
 * Runs one tool as the person in the context: validates the arguments, then turns a refusal
 * from the core into a message. Used by the MCP endpoint and by Ask. Anything else is a real error.
 */
export async function callTool(c: McpContext, name: string, args: unknown): Promise<{ out: unknown } | { error: string }> {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) return { error: `Unknown tool: ${name}` };
  const parsed = t.input.safeParse(args ?? {});
  if (!parsed.success) return { error: parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") };
  try {
    return { out: await t.run(c, parsed.data as never) };
  } catch (err) {
    if (KNOWN.some((K) => err instanceof K)) return { error: err instanceof CannotClose ? err.reasons.join(" ") : (err as Error).message };
    throw err;
  }
}

/** The JSON Schema of a tool's input, as MCP and the Messages API both take it. */
export const schemaOf = (name: string) => schemas.get(name) as Record<string, unknown>;

function errorResult(message: string) {
  return { content: [{ type: "text", text: message }], isError: true };
}
