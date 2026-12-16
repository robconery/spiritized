import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingView, type SubscriptionSync } from "../../core/billing/model";
import type { SubscriptionLookup, SubscriptionWriter } from "../../core/billing/ports";
import type { BillingSummary } from "../../core/billing/queries";
import { subscription } from "../../db/schema";

/** Query: the plan someone sees on their account page. */
export class D1BillingSummary implements BillingSummary {
  constructor(
    private readonly db: DrizzleD1Database,
    private readonly freePlan: string,
  ) {}

  async forUser(userId: string) {
    const [row] = await this.db.select().from(subscription).where(eq(subscription.userId, userId)).limit(1);
    return billingView(row ?? null, this.freePlan);
  }
}

/** Reads that billing commands make before they act. */
export class D1SubscriptionLookup implements SubscriptionLookup {
  constructor(private readonly db: DrizzleD1Database) {}

  async forUser(userId: string) {
    const [row] = await this.db.select().from(subscription).where(eq(subscription.userId, userId)).limit(1);
    return row ?? null;
  }

  async userIdForCustomer(customerId: string) {
    const [row] = await this.db
      .select({ userId: subscription.userId })
      .from(subscription)
      .where(eq(subscription.stripeCustomerId, customerId))
      .limit(1);
    return row?.userId ?? null;
  }
}

/** Writes to the subscription table. */
export class D1SubscriptionWriter implements SubscriptionWriter {
  constructor(private readonly db: DrizzleD1Database) {}

  async link(userId: string, customerId: string) {
    await this.db
      .insert(subscription)
      .values({ userId, stripeCustomerId: customerId, updatedAt: new Date() })
      .onConflictDoUpdate({ target: subscription.userId, set: { stripeCustomerId: customerId, updatedAt: new Date() } });
  }

  async sync(c: SubscriptionSync) {
    await this.db
      .update(subscription)
      .set({
        stripeSubscriptionId: c.subscriptionId,
        plan: c.plan,
        status: c.status,
        currentPeriodEnd: c.currentPeriodEnd,
        cancelAtPeriodEnd: c.cancelAtPeriodEnd,
        updatedAt: new Date(),
      })
      .where(eq(subscription.stripeCustomerId, c.customerId));
  }
}
