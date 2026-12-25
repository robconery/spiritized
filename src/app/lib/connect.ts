import { ConnectionRefused, NeedsReconnect, type Provider, TryLater } from "@/core/connections/model";
import { NotAllowed, ReadOnlyCompany } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { COMPANY_COOKIE } from "./company";
import { getUser } from "./session";

/** Carries one line from a sign-in back to the page, out of the address bar. Gone in half a minute. */
export const NOTICE_COOKIE = "pl_connect_notice";

/**
 * Where Square and Intuit send the browser after someone allows or refuses access. Finishes
 * the sign-in, reads the account's setup, then sends the browser on to a clean address, so the
 * code never stays in the address bar or in a referrer.
 */
export async function finishSignIn(req: Request, provider: Provider): Promise<Response> {
  const app = wire();
  const url = new URL(req.url);
  const page = `/app/connections/${provider}`;
  const cookies: string[] = [];
  const secure = app.appUrl.startsWith("https") ? "; Secure" : "";
  const go = (to: string, notice?: string) => {
    if (notice) cookies.push(`${NOTICE_COOKIE}=${encodeURIComponent(notice)}; Path=/app/connections; Max-Age=30; HttpOnly; SameSite=Lax${secure}`);
    const headers = new Headers({ Location: to, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    for (const c of cookies) headers.append("Set-Cookie", c);
    return new Response(null, { status: 303, headers });
  };
  const name = provider === "square" ? "Square" : "QuickBooks";

  const user = await getUser();
  if (!user) return go("/sign-in");
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error")) return go(page, `${name} wasn't connected because access wasn't allowed. Press Connect to try again.`);
  if (!state || !code) return go(page, `${name} sent back an incomplete answer. Press Connect to try again.`);
  try {
    const orgId = await app.finishConnect.execute({ provider, user: { id: user.id, name: user.name?.trim() || user.email.split("@")[0] }, state, code, externalId: url.searchParams.get("realmId") });
    cookies.push(`${COMPANY_COOKIE}=${encodeURIComponent(orgId)}; Path=/; Max-Age=${60 * 60 * 24 * 365}; HttpOnly; SameSite=Lax${secure}`);
    try {
      if (provider === "square") await app.readSquareCatalog.execute({ orgId, by: null });
      else await app.readChart.execute({ orgId, by: null });
    } catch (err) {
      // Connected all the same. The page offers to read it again.
      app.log.warn("first read after connecting failed", { provider, reason: err instanceof Error ? err.message : "unknown" });
    }
    return go(page);
  } catch (err) {
    if ([ConnectionRefused, NeedsReconnect, TryLater, NotAllowed, ReadOnlyCompany].some((K) => err instanceof K)) return go(page, (err as Error).message);
    throw err;
  }
}
