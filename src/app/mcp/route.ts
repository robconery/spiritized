import { authenticate } from "../lib/mcp/context";
import { handle } from "../lib/mcp/server";

/**
 * The MCP endpoint (D-021). Send `Authorization: Bearer <key>` with a key made on
 * the Connect page; it acts as that person in that company, with their role.
 */
export async function POST(req: Request) {
  const c = await authenticate(req);
  if (!c) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Send a valid API key as a Bearer token. Make one in the app under Connect." } }, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="mcp"' } });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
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
  if (!replies.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? replies : replies[0]);
}

/** No server-to-client stream: this server only answers requests. */
export function GET() {
  return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
}

export function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
