import { type SQL, and, count, eq, gt, inArray, like, ne, notExists, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingView, type SubscriptionSync } from "../../core/billing/model";
import type { BillingContacts, FoundingSeats, SeatHolds, SubscriptionLookup, SubscriptionWriter } from "../../core/billing/ports";
import type { BillingSummary } from "../../core/billing/queries";
import { foundingHold, org, subscription, user } from "../../db/schema";

/** Query: the plan a company sees on the account page and in the app header. */
export class D1BillingSummary implements BillingSummary {
  constructor(
    private readonly db: DrizzleD1Database,
    private readonly freePlan: string,
  ) {}

  async forOrg(orgId: string) {
    const [row] = await this.db.select().from(subscription).where(eq(subscription.orgId, orgId)).limit(1);
    return billingView(row ?? null, this.freePlan);
  }
}

/** Reads that billing commands make before they act. */
export class D1SubscriptionLookup implements SubscriptionLookup {
  constructor(private readonly db: DrizzleD1Database) {}

  async forOrg(orgId: string) {
    const [row] = await this.db.select().from(subscription).where(eq(subscription.orgId, orgId)).limit(1);
    return row ?? null;
  }

  async orgIdForCustomer(customerId: string) {
    const [row] = await this.db.select({ orgId: subscription.orgId }).from(subscription).where(eq(subscription.stripeCustomerId, customerId)).limit(1);
    return row?.orgId ?? null;
  }

  async paidBy(userId: string) {
    return this.db.select().from(subscription).where(eq(subscription.paidBy, userId));
  }
}

/** Writes to the subscription table. */
export class D1SubscriptionWriter implements SubscriptionWriter {
  constructor(private readonly db: DrizzleD1Database) {}

  async link(input: { orgId: string; paidBy: string; customerId: string }) {
    const now = new Date();
    await this.db
      .insert(subscription)
      .values({ orgId: input.orgId, paidBy: input.paidBy, stripeCustomerId: input.customerId, updatedAt: now })
      .onConflictDoUpdate({ target: subscription.orgId, set: { paidBy: input.paidBy, stripeCustomerId: input.customerId, updatedAt: now } });
  }

  async sync(c: SubscriptionSync) {
    await this.db
      .update(subscription)
      .set({
        stripeSubscriptionId: c.subscriptionId,
        plan: c.plan,
        status: c.status,
        currentPeriodEnd: c.currentPeriodEnd,
        trialEnd: c.trialEnd,
        cancelAtPeriodEnd: c.cancelAtPeriodEnd,
        updatedAt: new Date(),
      })
      .where(eq(subscription.stripeCustomerId, c.customerId));
  }
}

/** Query: the owner of a company, to write to about its billing. */
export class D1BillingContacts implements BillingContacts {
  constructor(private readonly db: DrizzleD1Database) {}

  async ownerOf(orgId: string) {
    const [row] = await this.db
      .select({ email: user.email, name: user.name, company: org.name })
      .from(org)
      .innerJoin(user, eq(user.id, org.ownerId))
      .where(eq(org.id, orgId))
      .limit(1);
    return row ? { email: row.email, name: row.name ?? "", company: row.company } : null;
  }
}

/** A subscription that takes a founding place: a trial or a paying one, at a company that isn't free. */
const TAKES_A_SEAT = and(like(subscription.plan, "founding-%"), inArray(subscription.status, ["trialing", "active", "past_due"]), eq(org.comped, false)) as SQL;

const takenSeats = (db: DrizzleD1Database) => db.select({ n: count() }).from(subscription).innerJoin(org, eq(org.id, subscription.orgId)).where(TAKES_A_SEAT);

/** Holds still good at `now`, leaving out companies that already have their place and `exceptOrg`. */
const heldSeats = (db: DrizzleD1Database, now: Date, exceptOrg: string) =>
  db
    .select({ n: count() })
    .from(foundingHold)
    .where(
      and(
        gt(foundingHold.expiresAt, now),
        ne(foundingHold.orgId, exceptOrg),
        notExists(
          db
            .select({ one: sql`1` })
            .from(subscription)
            .innerJoin(org, eq(org.id, subscription.orgId))
            .where(and(eq(subscription.orgId, foundingHold.orgId), TAKES_A_SEAT)),
        ),
      ),
    );

/** Reads how many founding places are taken or held (D-041). */
export class D1FoundingSeats implements FoundingSeats {
  constructor(private readonly db: DrizzleD1Database) {}

  async count(now: Date, exceptOrg = "") {
    const [[taken], [held]] = await Promise.all([takenSeats(this.db), heldSeats(this.db, now, exceptOrg)]);
    return { taken: taken?.n ?? 0, held: held?.n ?? 0 };
  }

  async heldBy(orgId: string, now: Date) {
    const [row] = await this.db.select().from(foundingHold).where(and(eq(foundingHold.orgId, orgId), gt(foundingHold.expiresAt, now))).limit(1);
    return Boolean(row);
  }
}

/** Writes holds on founding places. The count and the insert are one statement, so SQLite can't give the last place twice. */
export class D1SeatHolds implements SeatHolds {
  constructor(private readonly db: DrizzleD1Database) {}

  async hold(i: { orgId: string; now: Date; until: Date; seats: number }) {
    await this.db.run(sql`
      insert into founding_hold (org_id, expires_at)
      select ${i.orgId}, ${i.until.getTime()}
      where (${takenSeats(this.db)}) + (${heldSeats(this.db, i.now, i.orgId)}) < ${i.seats}
      on conflict (org_id) do update set expires_at = excluded.expires_at`);
  }

  async release(orgId: string) {
    await this.db.delete(foundingHold).where(eq(foundingHold.orgId, orgId));
  }
}
