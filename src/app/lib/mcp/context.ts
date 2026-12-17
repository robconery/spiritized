import { bearer, hashKey, shouldTouch } from "@/core/access/model";
import type { Actor } from "@/core/floor/commands";
import { InvalidEntry } from "@/core/ledger/model";
import type { Plant } from "@/core/plant/queries";
import type { Org } from "@/core/tenancy/model";
import { wire } from "@/wiring";

export type App = ReturnType<typeof wire>;
export type McpContext = { app: App; who: Actor; org: Org; plant: Plant; now: Date; keyName: string };

/** Turns the Authorization header into the person and company the key acts for, or null. */
export async function authenticate(req: Request): Promise<McpContext | null> {
  const token = bearer(req.headers.get("authorization"));
  if (!token) return null;
  const app = wire();
  const key = await app.keyLookup.byHash(await hashKey(token));
  if (!key) return null;
  const [team, org, plant] = await Promise.all([app.teamList.forOrg(key.orgId), app.orgProfile.forOrg(key.orgId), app.plantReader.forOrg(key.orgId)]);
  const member = team.members.find((m) => m.userId === key.userId);
  if (!member || !org) return null; // removed from the company: the key stops working
  const now = app.now();
  if (shouldTouch(key, now)) await app.keyWriter.touch(key.id, now);
  return { app, org, plant, now, keyName: key.name, who: { orgId: org.id, userId: member.userId, name: member.name || member.email, role: member.role } };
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
