import { and, count, desc, eq, isNull } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { AdminInvite } from "../../core/admin/model";
import type { CompWriter, InviteLookup, InviteWriter } from "../../core/admin/ports";
import type { AdminReader } from "../../core/admin/queries";
import { adminInvite, membership, org, subscription, user } from "../../db/schema";

/** Query: every real company with its owner, team size and subscription, and every admin invite. */
export class D1AdminReader implements AdminReader {
  constructor(private readonly db: DrizzleD1Database) {}

  async companies() {
    const rows = await this.db
      .select({ org, ownerEmail: user.email, ownerName: user.name, sub: subscription })
      .from(org)
      .innerJoin(user, eq(user.id, org.ownerId))
      .leftJoin(subscription, eq(subscription.orgId, org.id))
      .where(eq(org.sample, false))
      .orderBy(desc(org.createdAt));
    const sizes = await this.db.select({ orgId: membership.orgId, n: count() }).from(membership).groupBy(membership.orgId);
    const team = new Map(sizes.map((s) => [s.orgId, s.n]));
    return rows.map((r) => ({
      orgId: r.org.id,
      name: r.org.name,
      createdAt: r.org.createdAt,
      ownerEmail: r.ownerEmail,
      ownerName: r.ownerName ?? "",
      members: team.get(r.org.id) ?? 1,
      comped: r.org.comped,
      sub: r.sub,
    }));
  }

  async invites() {
    return this.db.select().from(adminInvite).orderBy(desc(adminInvite.createdAt)).limit(200);
  }
}

/** Writes a company's free status. */
export class D1CompWriter implements CompWriter {
  constructor(private readonly db: DrizzleD1Database) {}

  async setComped(orgId: string, comped: boolean) {
    await this.db.update(org).set({ comped }).where(and(eq(org.id, orgId), eq(org.sample, false)));
  }
}

/** Writes admin invites. */
export class D1InviteWriter implements InviteWriter {
  constructor(private readonly db: DrizzleD1Database) {}

  async add(invite: AdminInvite) {
    await this.db.insert(adminInvite).values(invite);
  }

  async accept(id: string, orgId: string, at: Date) {
    await this.db.update(adminInvite).set({ acceptedAt: at, orgId }).where(and(eq(adminInvite.id, id), isNull(adminInvite.acceptedAt)));
  }
}

/** Reads admin invites. */
export class D1InviteLookup implements InviteLookup {
  constructor(private readonly db: DrizzleD1Database) {}

  async openFor(email: string) {
    const [row] = await this.db
      .select()
      .from(adminInvite)
      .where(and(eq(adminInvite.email, email.trim().toLowerCase()), isNull(adminInvite.acceptedAt)))
      .orderBy(desc(adminInvite.createdAt))
      .limit(1);
    return row ?? null;
  }

  async forOrg(orgId: string) {
    const [row] = await this.db.select().from(adminInvite).where(eq(adminInvite.orgId, orgId)).limit(1);
    return row ?? null;
  }
}
