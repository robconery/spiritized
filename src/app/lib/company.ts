import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Actor } from "@/core/floor/commands";
import { accessFor } from "@/core/billing/model";
import { type Org, type Permission, type Role, allowed } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { requireUser } from "./session";

export const COMPANY_COOKIE = "sp_company";
export const FACILITY_COOKIE = "sp_facility";

type Person = Awaited<ReturnType<typeof requireUser>>;

/** Someone acting in one of their companies: their role there, and what the company's plan allows. */
async function actorIn(user: Person, c: { org: Org; role: Role }) {
  // What this company may do: read-only without an active trial or plan (D-038).
  const access = accessFor(c.org, await wire().subscriptionFor(c.org.id), new Date());
  const who: Actor = { orgId: c.org.id, userId: user.id, name: user.name?.trim() || user.email.split("@")[0], role: c.role, readOnly: !access.writable };
  return { access, who };
}

/** The signed-in person as an actor in a company they name, or null when they don't belong to it. */
export async function memberOf(user: Person, orgId: string): Promise<Actor | null> {
  const mine = (await wire().myCompanies.forUser(user.id)).find((c) => c.org.id === orgId);
  return mine ? (await actorIn(user, mine)).who : null;
}

/**
 * The signed-in person, the company they are working in and their role there.
 * The company comes from a cookie, checked against their memberships on every request.
 * Someone with no company yet is sent to /welcome.
 */
export const requireMember = cache(async () => {
  const user = await requireUser();
  const app = wire();
  let companies = await app.myCompanies.forUser(user.id);
  if (!companies.length) {
    await app.acceptInvites.execute({ userId: user.id, email: user.email });
    companies = await app.myCompanies.forUser(user.id);
  }
  if (!companies.length) redirect("/welcome");
  const jar = await cookies();
  const wanted = jar.get(COMPANY_COOKIE)?.value;
  const current = companies.find((c) => c.org.id === wanted) ?? companies.find((c) => !c.org.sample) ?? companies[0];
  const [plant, { access, who }] = await Promise.all([app.plantReader.forOrg(current.org.id), actorIn(user, current)]);
  const wantedFacility = jar.get(FACILITY_COOKIE)?.value;
  const facility = plant.facilities.find((f) => f.id === wantedFacility && f.kind === "dsp") ?? plant.facilities.find((f) => f.kind === "dsp") ?? plant.facilities[0];
  return { user, org: current.org, role: current.role, companies, plant, facility, who, access, can: (p: Permission) => allowed(who, p) };
});

export type MemberContext = Awaited<ReturnType<typeof requireMember>>;

/** Sends someone without the permission back to the inbox. */
export async function requirePermission(p: Permission) {
  const m = await requireMember();
  if (!m.can(p)) redirect("/app?denied=1");
  return m;
}
