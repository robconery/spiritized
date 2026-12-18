/** Shared bits for the OAuth endpoints: CORS, metadata documents and errors. */
import { OAuthRefused } from "@/core/oauth/model";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
};

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store", ...extra } });

export const originOf = (req: Request) => new URL(req.url).origin;

/** RFC 9728: where the MCP resource says its authorization server is. */
export function resourceMetadata(origin: string) {
  return { resource: `${origin}/mcp`, authorization_servers: [origin], bearer_methods_supported: ["header"], scopes_supported: ["mcp"], resource_name: "Proofline" };
}

/** RFC 8414 authorization server metadata. */
export function serverMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["mcp"],
  };
}

export function refusal(err: unknown) {
  if (err instanceof OAuthRefused) return json({ error: err.code, error_description: err.message }, err.code === "invalid_client" ? 401 : 400);
  throw err;
}
