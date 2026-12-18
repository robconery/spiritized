import { ACCESS_PREFIX, ACCESS_TTL_S, REFRESH_PREFIX } from "@/core/oauth/model";
import { wire } from "@/wiring";
import { json, preflight, refusal } from "../../lib/mcp/oauth-http";

/** The token endpoint: authorization_code (with PKCE) and refresh_token grants. */
export async function POST(req: Request) {
  const type = req.headers.get("content-type") ?? "";
  const f: Record<string, string> = {};
  if (type.includes("application/json")) Object.assign(f, (await req.json().catch(() => ({}))) as Record<string, string>);
  else new URLSearchParams(await req.text()).forEach((v, k) => (f[k] = v));
  // Some clients send client_id in Basic auth even as public clients.
  const basic = /^Basic\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (basic && !f.client_id) f.client_id = decodeURIComponent(atob(basic).split(":")[0] ?? "");

  const app = wire();
  const access = `${ACCESS_PREFIX}${app.secret()}`;
  const refresh = `${REFRESH_PREFIX}${app.secret()}`;
  try {
    if (f.grant_type === "authorization_code") {
      await app.exchangeCode.execute({ code: f.code ?? "", clientId: f.client_id ?? "", redirectUri: f.redirect_uri ?? "", verifier: f.code_verifier ?? "", access, refresh });
    } else if (f.grant_type === "refresh_token") {
      await app.refreshTokens.execute({ refresh: f.refresh_token ?? "", clientId: f.client_id ?? "", access, nextRefresh: refresh });
    } else {
      return json({ error: "unsupported_grant_type", error_description: "Use authorization_code or refresh_token." }, 400);
    }
  } catch (err) {
    return refusal(err);
  }
  return json({ access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: "mcp" });
}

export const OPTIONS = preflight;
