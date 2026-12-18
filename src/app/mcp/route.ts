import { authenticate } from "../lib/mcp/context";
import { handle } from "../lib/mcp/server";
import { CORS, originOf, preflight } from "../lib/mcp/oauth-http";

/**
 * The MCP endpoint (D-021). Send `Authorization: Bearer <key>` with a key made on
 * the Connect page; it acts as that person in that company, with their role.
 */
export async function POST(req: Request) {
  const c = await authenticate(req);
  if (!c) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Sign in to connect, or send an API key from the Connect page as a Bearer token." } }, { status: 401, headers: { ...CORS, "WWW-Authenticate": `Bearer resource_metadata="${originOf(req)}/.well-known/oauth-protected-resource/mcp"` } });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: CORS });
  }
  const msgs = Array.isArray(body) ? body : [body];
  const replies = [];
  for (const m of msgs) {
    if (!m || typeof m !== "object" || typeof (m as { method?: unknown }).method !== "string") {
      if (m && typeof m === "object" && ("result" in m || "error" in m)) continue; // a response from the client
      replies.push({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } });
      continue;
    }
    const r = await handle(m as Parameters<typeof handle>[0], c, c.app.appName);
    if (r) replies.push(r);
  }
  if (!replies.length) return new Response(null, { status: 202, headers: CORS });
  return Response.json(Array.isArray(body) ? replies : replies[0], { headers: CORS });
}

/** No server-to-client stream: this server only answers requests. */
export function GET() {
  return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
}

export function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export const OPTIONS = preflight;
