import { InvalidEntry } from "../ledger/model";
import { cleanName } from "../plant/model";
import type { Clock, IdGen } from "../shared/ports";
import { type Role, ROLES, cleanEmail, must } from "./model";
import type { CompanyWriter, NewCompany, TeamWriter } from "./ports";
import type { TeamList } from "./queries";

type Who = { orgId: string; userId: string; name: string; role: Role };

/** Makes a company with its first distillery. The person who makes it is its owner. */
export class CreateCompany {
  constructor(private readonly d: { companies: CompanyWriter; ids: IdGen; clock: Clock }) {}
  /** `comped` is true for a company that never pays (Rob's own, D-038). */
  async execute(input: { userId: string; name: string; facilityName: string; registry: string | null; location: string | null; comped?: boolean }): Promise<string> {
    const now = this.d.clock.now();
    const orgId = `o_${this.d.ids.next()}`;
    const name = cleanName(input.name, "company");
    const facilityId = `f_${this.d.ids.next()}`;
    const v = (n: string, kind: NewCompany["vessels"][number]["kind"], capacityGal: number | null) => ({ id: `v_${this.d.ids.next()}`, orgId, facilityId, name: n, kind, capacityGal });
    await this.d.companies.create({
      org: { id: orgId, name, sample: false, comped: Boolean(input.comped), ownerId: input.userId, invoicePrefix: name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "INV", address: input.location?.trim() || null, createdAt: now },
      facility: { id: facilityId, orgId, name: cleanName(input.facilityName || "Distillery", "facility"), kind: "dsp", registry: input.registry?.trim().toUpperCase() || null, location: input.location?.trim() || null },
      owner: { orgId, userId: input.userId, role: "owner", createdAt: now },
      // A starting set most craft distilleries have. Rename or add more under Setup.
      vessels: [v("Fermenter 1", "fermenter", 500), v("Fermenter 2", "fermenter", 500), v("Still", "still", 300), v("Spirit receiver", "receiver", 200), v("Feints tank", "feints", 100), v("Proofing tank 1", "proofing", 300)],
      barrels: [],
      skus: [],
    });
    return orgId;
  }
}

/** Renames a company or changes the address printed on invoices. */
export class UpdateCompany {
  constructor(private readonly d: { companies: CompanyWriter }) {}
  async execute(input: { who: Who; name: string; address: string | null }): Promise<void> {
    must(input.who, "setup");
    await this.d.companies.rename(input.who.orgId, cleanName(input.name, "company"), input.address?.trim() || null);
  }
}

/** Invites someone by email. They join the first time they sign in with that address. */
export class InviteMember {
  constructor(private readonly d: { team: TeamWriter; list: TeamList; ids: IdGen; clock: Clock }) {}
  async execute(input: { who: Who; email: string; role: Role }): Promise<string> {
    must(input.who, "team");
    if (!(input.role in ROLES)) throw new InvalidEntry("Pick a role.");
    const email = cleanEmail(input.email);
    const team = await this.d.list.forOrg(input.who.orgId);
    if (team.members.some((m) => m.email.toLowerCase() === email)) throw new InvalidEntry(`${email} is already on the team.`);
    if (team.invites.some((i) => i.email === email && !i.acceptedAt)) throw new InvalidEntry(`${email} is already invited.`);
    const id = this.d.ids.next();
    await this.d.team.invite({ id, orgId: input.who.orgId, email, role: input.role, invitedBy: input.who.name, createdAt: this.d.clock.now(), acceptedAt: null });
    return id;
  }
}

/** Joins every company that invited this email address. */
export class AcceptInvites {
  constructor(private readonly d: { team: TeamWriter; list: TeamList; clock: Clock }) {}
  async execute(input: { userId: string; email: string }): Promise<void> {
    const waiting = await this.d.list.waitingFor(input.email.toLowerCase());
    const now = this.d.clock.now();
    for (const i of waiting) await this.d.team.accept(i.id, { orgId: i.orgId, userId: input.userId, role: i.role, createdAt: now }, now);
  }
}

/** Removes someone from the company. The owner who pays can't be removed. */
export class RemoveMember {
  constructor(private readonly d: { team: TeamWriter; list: TeamList }) {}
  async execute(input: { who: Who; userId: string; ownerId: string }): Promise<void> {
    must(input.who, "team");
    if (input.userId === input.ownerId) throw new InvalidEntry("The owner who pays for the company can't be removed.");
    if (input.userId === input.who.userId) throw new InvalidEntry("You can't remove yourself.");
    await this.d.team.remove(input.who.orgId, input.userId);
  }
}
