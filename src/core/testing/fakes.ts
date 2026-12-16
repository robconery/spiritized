import type { Users } from "../account/ports";
import type { SubscriptionRecord, SubscriptionSync } from "../billing/model";
import type { PaymentGateway, SubscriptionLookup, SubscriptionWriter } from "../billing/ports";
import type { FileUpload, FileWriter } from "../files/ports";
import type { Clock, Logger } from "../shared/ports";

/** In-memory subscription rows. One fake stands in for the lookup and the writer. */
export class FakeSubscriptions implements SubscriptionLookup, SubscriptionWriter {
  rows = new Map<string, SubscriptionRecord>();

  constructor(seed: SubscriptionRecord[] = []) {
    for (const r of seed) this.rows.set(r.userId, r);
  }
  async forUser(userId: string) {
    return this.rows.get(userId) ?? null;
  }
  async userIdForCustomer(customerId: string) {
    return [...this.rows.values()].find((r) => r.stripeCustomerId === customerId)?.userId ?? null;
  }
  async link(userId: string, customerId: string) {
    this.rows.set(userId, {
      userId,
      stripeCustomerId: customerId,
      stripeSubscriptionId: null,
      plan: "free",
      status: "none",
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    });
  }
  async sync(c: SubscriptionSync) {
    const row = [...this.rows.values()].find((r) => r.stripeCustomerId === c.customerId);
    if (!row) return;
    Object.assign(row, {
      stripeSubscriptionId: c.subscriptionId,
      plan: c.plan,
      status: c.status,
      currentPeriodEnd: c.currentPeriodEnd,
      cancelAtPeriodEnd: c.cancelAtPeriodEnd,
    });
  }
}

/** Records what would have gone to Stripe. */
export class FakeGateway implements PaymentGateway {
  customersCreated: string[] = [];
  checkouts: { customerId: string; priceId: string }[] = [];
  cancelled: string[] = [];

  async createCustomer(input: { userId: string }) {
    this.customersCreated.push(input.userId);
    return `cus_${input.userId}`;
  }
  async checkoutUrl(input: { customerId: string; priceId: string }) {
    this.checkouts.push(input);
    return `https://checkout.test/${input.customerId}`;
  }
  async portalUrl(input: { customerId: string }) {
    return `https://portal.test/${input.customerId}`;
  }
  async cancelNow(subscriptionId: string) {
    this.cancelled.push(subscriptionId);
  }
}

export class FakeUsers implements Users {
  names = new Map<string, string>();
  images = new Map<string, string | null>();
  deleted: string[] = [];
  async setImage(userId: string, url: string | null) {
    this.images.set(userId, url);
  }
  async rename(userId: string, name: string) {
    this.names.set(userId, name);
  }
  async delete(userId: string) {
    this.deleted.push(userId);
  }
}

/** In-memory file storage. */
export class FakeFiles implements FileWriter {
  stored = new Map<string, FileUpload>();
  async put(file: FileUpload) {
    this.stored.set(file.key, file);
  }
  async remove(key: string) {
    this.stored.delete(key);
  }
}

/** Keeps what was logged, so a spec can check it. */
export class RecordingLogger implements Logger {
  warnings: string[] = [];
  info() {}
  warn(message: string) {
    this.warnings.push(message);
  }
  error() {}
}

export class FixedClock implements Clock {
  constructor(private readonly at: Date) {}
  now() {
    return this.at;
  }
}

/** A subscription row with sensible defaults. */
export function aSubscription(over: Partial<SubscriptionRecord> = {}): SubscriptionRecord {
  return {
    userId: "u1",
    stripeCustomerId: "cus_1",
    stripeSubscriptionId: "sub_1",
    plan: "pro",
    status: "active",
    currentPeriodEnd: new Date("2026-02-01T00:00:00Z"),
    cancelAtPeriodEnd: false,
    ...over,
  };
}
