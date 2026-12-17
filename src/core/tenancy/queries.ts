import type { Invite, Org, Role } from "./model";

export type MyCompany = { org: Org; role: Role };
export type Member = { userId: string; name: string; email: string; role: Role; since: Date };
export type Team = { members: Member[]; invites: Invite[] };

/** The companies someone belongs to. */
export interface MyCompanies {
  forUser(userId: string): Promise<MyCompany[]>;
}

/** The people in a company, and who is invited. */
export interface TeamList {
  forOrg(orgId: string): Promise<Team>;
  /** Invitations waiting for this email address. */
  waitingFor(email: string): Promise<Invite[]>;
}

/** One company's own details. */
export interface OrgProfile {
  forOrg(orgId: string): Promise<Org | null>;
}
