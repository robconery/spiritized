import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingView, type SubscriptionSync } from "../../core/billing/model";
import type { BillingContacts, SubscriptionLookup, SubscriptionWriter } from "../../core/billing/ports";
import type { BillingSummary } from "../../core/billing/queries";
import { org, subscription, user } from "../../db/schema";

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
