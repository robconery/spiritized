import { wire } from "@/wiring";
import { json, preflight, refusal } from "../../lib/mcp/oauth-http";

/** RFC 7591 dynamic client registration, for public clients using PKCE. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "invalid_client_metadata", error_description: "Send JSON." }, 400);
  }
  try {
    const app = wire();
    const id = await app.registerClient.execute({ name: body.client_name, redirectUris: body.redirect_uris });
    const client = await app.clientLookup.byId(id);
    return json(
      {
        client_id: id,
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: client?.name,
        redirect_uris: client?.redirectUris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      },
      201,
    );
  } catch (err) {
    return refusal(err);
  }
}

export const OPTIONS = preflight;
