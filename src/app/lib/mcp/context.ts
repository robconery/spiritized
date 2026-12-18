import { KEY_PREFIX, hashKey, shouldTouch } from "@/core/access/model";
import { ACCESS_PREFIX } from "@/core/oauth/model";
import type { Actor } from "@/core/floor/commands";
import { InvalidEntry } from "@/core/ledger/model";
import type { Plant } from "@/core/plant/queries";
import type { Org } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { accessFor } from "@/core/billing/model";

export type App = ReturnType<typeof wire>;
export type McpContext = { app: App; who: Actor; org: Org; plant: Plant; now: Date; keyName: string };

/** Turns the Authorization header into the person and company the key acts for, or null. */
export async function authenticate(req: Request): Promise<McpContext | null> {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  const app = wire();
  const now = app.now();
  let who: { orgId: string; userId: string; label: string } | null = null;
  if (token.startsWith(KEY_PREFIX)) {
    const key = await app.keyLookup.byHash(await hashKey(token));
    if (!key) return null;
    if (shouldTouch(key, now)) await app.keyWriter.touch(key.id, now);
    who = { orgId: key.orgId, userId: key.userId, label: key.name };
  } else if (token.startsWith(ACCESS_PREFIX)) {
    const t = await app.tokenLookup.byHash(await hashKey(token));
    if (!t || t.kind !== "access" || t.revokedAt || t.expiresAt < now) return null;
    who = { orgId: t.orgId, userId: t.userId, label: "connected app" };
  }
  if (!who) return null;
  const [team, org, plant, sub] = await Promise.all([app.teamList.forOrg(who.orgId), app.orgProfile.forOrg(who.orgId), app.plantReader.forOrg(who.orgId), app.subscriptionFor(who.orgId)]);
  const member = team.members.find((m) => m.userId === who.userId);
  if (!member || !org) return null; // removed from the company: access stops
  // A read-only company (no active trial or plan) can read but not write here either (D-038).
  const readOnly = !accessFor(org, sub, now).writable;
  return { app, org, plant, now, keyName: who.label, who: { orgId: org.id, userId: member.userId, name: member.name || member.email, role: member.role, readOnly } };
}

/** The same context for someone signed in to the app, so Ask runs the tools as them (D-026). */
export async function contextForMember(m: { org: Org; plant: Plant; who: Actor }): Promise<McpContext> {
  const app = wire();
  return { app, org: m.org, plant: m.plant, who: m.who, now: app.now(), keyName: "Ask" };
}

/** The facility a tool works on: the one named, else the distillery, else the first. */
export function facilityFor(c: McpContext, idOrName?: string | null) {
  const fs = c.plant.facilities;
  if (idOrName) {
    const f = fs.find((x) => x.id === idOrName || x.name.toLowerCase() === idOrName.toLowerCase());
    if (!f) throw new InvalidEntry(`No facility called ${idOrName}. Facilities: ${fs.map((x) => x.name).join(", ")}.`);
    return f;
  }
  const f = fs.find((x) => x.kind === "dsp") ?? fs[0];
  if (!f) throw new InvalidEntry("This company has no facility yet. Add one with add_facility.");
  return f;
}

/** A vessel by id or name (FV-1, "pot still"). */
export function vesselFor(c: McpContext, idOrName: string, facilityId?: string) {
  const want = idOrName.toLowerCase().replace(/\s+/g, " ").trim();
  const pool = c.plant.vessels.filter((v) => !facilityId || v.facilityId === facilityId);
  const v = pool.find((x) => x.id === idOrName) ?? pool.find((x) => x.name.toLowerCase() === want);
  if (!v) throw new InvalidEntry(`No vessel called ${idOrName}. Vessels: ${pool.map((x) => x.name).join(", ")}.`);
  return v;
}

/** A barrel by id or barrel number. */
export function barrelIdFor(c: McpContext, idOrNumber: string) {
  const b = c.plant.barrels.find((x) => x.id === idOrNumber || x.number.toLowerCase() === idOrNumber.toLowerCase());
  if (!b) throw new InvalidEntry(`No barrel numbered ${idOrNumber}.`);
  return b.id;
}

/** A product by id, code or name. */
export function skuFor(c: McpContext, idOrCode: string) {
  const w = idOrCode.toLowerCase();
  const s = c.plant.skus.find((x) => x.id === idOrCode || x.code.toLowerCase() === w || x.name.toLowerCase() === w);
  if (!s) throw new InvalidEntry(`No product ${idOrCode}. Products: ${c.plant.skus.map((x) => `${x.code} (${x.name})`).join(", ")}.`);
  return s;
}
