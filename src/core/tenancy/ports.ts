import type { Barrel, Facility, Sku, Vessel } from "../plant/model";
import type { Invite, Membership, Org } from "./model";

/** A new company with its first facility and its owner, written together. */
export type NewCompany = { org: Org; facility: Facility; owner: Membership; vessels: Vessel[]; barrels: Barrel[]; skus: Sku[] };

/** Creates companies. */
export interface CompanyWriter {
  create(c: NewCompany): Promise<void>;
  rename(orgId: string, name: string, address: string | null): Promise<void>;
}

/** Adds and removes people. */
export interface TeamWriter {
  invite(i: Invite): Promise<void>;
  /** Turns the invite into a membership. */
  accept(inviteId: string, m: Membership, at: Date): Promise<void>;
  remove(orgId: string, userId: string): Promise<void>;
}
