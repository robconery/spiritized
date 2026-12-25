/** Companies, the people in them and what each may do. */
import { InvalidEntry } from "../ledger/model";

export type Role = "owner" | "bookkeeper" | "staff";
export const ROLES: Record<Role, { name: string; does: string }> = {
  owner: { name: "Owner", does: "Everything: approves, closes, invoices, billing and the team." },
  bookkeeper: { name: "Back office", does: "Approves drafts, closes months, invoices customers. Can't change billing or the team." },
  staff: { name: "Floor", does: "Logs work on the floor and sees what is in every tank and barrel." },
};

export type Org = { id: string; name: string; sample: boolean; comped: boolean; ownerId: string; invoicePrefix: string; address: string | null; createdAt: Date };
export type Membership = { orgId: string; userId: string; role: Role; createdAt: Date };
export type Invite = { id: string; orgId: string; email: string; role: Role; invitedBy: string; createdAt: Date; acceptedAt: Date | null };

/** Something someone wants to do. Checked on the server for every action. */
export type Permission = "log" | "approve" | "close" | "invoice" | "setup" | "team" | "billing" | "export";

const GRANTS: Record<Role, Permission[]> = {
  owner: ["log", "approve", "close", "invoice", "setup", "team", "billing", "export"],
  bookkeeper: ["log", "approve", "close", "invoice", "export"],
  staff: ["log"],
};

export const can = (role: Role, p: Permission) => GRANTS[role].includes(p);

export class NotAllowed extends Error {
  constructor(p: Permission) {
    super(`Your role can't do that (${p}). Ask an owner.`);
  }
}
/** The company can't take new work: no trial started, or the trial or subscription lapsed (D-038). */
export class ReadOnlyCompany extends Error {
  constructor() {
    super("This distillery is read-only until a plan is active. The owner can start one from Billing.");
  }
}

/** What a read-only company can no longer do. Team and billing stay open so the owner can fix it, and a full export always works (D-044). */
export const WRITE_PERMISSIONS: ReadonlySet<Permission> = new Set(["log", "approve", "close", "invoice", "setup"]);

/** Who is acting: their role, and whether their company is read-only. */
export type Acting = { role: Role; readOnly?: boolean };

export const allowed = (who: Acting, p: Permission) => can(who.role, p) && !(who.readOnly && WRITE_PERMISSIONS.has(p));

export function must(who: Acting, p: Permission) {
  if (!can(who.role, p)) throw new NotAllowed(p);
  if (who.readOnly && WRITE_PERMISSIONS.has(p)) throw new ReadOnlyCompany();
}

export class NotAMember extends Error {
  constructor() {
    super("You're not a member of that company.");
  }
}

export function cleanEmail(email: string): string {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new InvalidEntry("That doesn't look like an email address.");
  return e;
}
