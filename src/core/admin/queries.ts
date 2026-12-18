import type { AdminInvite, CompanyRow } from "./model";

/** What the admin pages read: every real company and every invite. */
export interface AdminReader {
  companies(): Promise<CompanyRow[]>;
  invites(): Promise<AdminInvite[]>;
}
