import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Actor } from "@/core/floor/commands";
import { type Permission, can } from "@/core/tenancy/model";
import { wire } from "@/wiring";
import { requireUser } from "./session";

export const COMPANY_COOKIE = "sp_company";
export const FACILITY_COOKIE = "sp_facility";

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
  const plant = await app.plantReader.forOrg(current.org.id);
  const wantedFacility = jar.get(FACILITY_COOKIE)?.value;
  const facility = plant.facilities.find((f) => f.id === wantedFacility && f.kind === "dsp") ?? plant.facilities.find((f) => f.kind === "dsp") ?? plant.facilities[0];
  const who: Actor = { orgId: current.org.id, userId: user.id, name: user.name?.trim() || user.email.split("@")[0], role: current.role };
  return { user, org: current.org, role: current.role, companies, plant, facility, who, can: (p: Permission) => can(current.role, p) };
});

export type MemberContext = Awaited<ReturnType<typeof requireMember>>;

/** Sends someone without the permission back to the inbox. */
export async function requirePermission(p: Permission) {
  const m = await requireMember();
  if (!m.can(p)) redirect("/app?denied=1");
  return m;
}
