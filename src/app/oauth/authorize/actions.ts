"use server";

import { redirect } from "next/navigation";
import { OAuthRefused } from "@/core/oauth/model";
import { wire } from "@/wiring";
import { requireUser } from "../../lib/session";

function back(redirectUri: string, params: Record<string, string>) {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.toString();
}

/** The person said yes: make a code for the company they picked and send them back to the app. */
export async function allowAction(form: FormData) {
  const user = await requireUser();
  const app = wire();
  const get = (k: string) => String(form.get(k) ?? "");
  const orgId = get("orgId");
  const mine = await app.myCompanies.forUser(user.id);
  const pick = mine.find((c) => c.org.id === orgId);
  if (!pick) throw new OAuthRefused("access_denied", "Pick one of your companies.");
  const code = app.secret();
  await app.approveClient.execute({
    who: { orgId, userId: user.id, name: user.name || user.email, role: pick.role },
    clientId: get("client_id"),
    redirectUri: get("redirect_uri"),
    challenge: get("code_challenge"),
    method: get("code_challenge_method"),
    code,
  });
  redirect(back(get("redirect_uri"), { code, state: get("state"), iss: get("issuer") }));
}

/** The person said no. The app is told, and nothing is stored. */
export async function denyAction(form: FormData) {
  await requireUser();
  const app = wire();
  const client = await app.clientLookup.byId(String(form.get("client_id") ?? ""));
  const uri = String(form.get("redirect_uri") ?? "");
  if (!client?.redirectUris.includes(uri)) redirect("/app/connect");
  redirect(back(uri, { error: "access_denied", error_description: "The person declined.", state: String(form.get("state") ?? "") }));
}
