import type { Users } from "../account/ports";
import type { SubscriptionRecord, SubscriptionSync } from "../billing/model";
import type { FoundingSeats, PaymentGateway, SeatHolds, SubscriptionLookup, SubscriptionWriter } from "../billing/ports";
import type { FileUpload, FileWriter } from "../files/ports";
import type { Clock, Logger, Mail, Mailer } from "../shared/ports";

/** In-memory subscription rows, one per company. One fake stands in for the lookup and the writer. */
export class FakeSubscriptions implements SubscriptionLookup, SubscriptionWriter {
  rows = new Map<string, SubscriptionRecord>();

  constructor(seed: SubscriptionRecord[] = []) {
    for (const r of seed) this.rows.set(r.orgId, r);
  }
  async forOrg(orgId: string) {
    return this.rows.get(orgId) ?? null;
  }
  async orgIdForCustomer(customerId: string) {
    return [...this.rows.values()].find((r) => r.stripeCustomerId === customerId)?.orgId ?? null;
  }
  async paidBy(userId: string) {
    return [...this.rows.values()].filter((r) => r.paidBy === userId);
  }
  async link(input: { orgId: string; paidBy: string; customerId: string }) {
    this.rows.set(input.orgId, {
      orgId: input.orgId,
      paidBy: input.paidBy,
      stripeCustomerId: input.customerId,
      stripeSubscriptionId: null,
      plan: "free",
      status: "none",
      currentPeriodEnd: null,
      trialEnd: null,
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
      trialEnd: c.trialEnd,
      cancelAtPeriodEnd: c.cancelAtPeriodEnd,
    });
  }
}

/** Founding places in memory. `taken` stands for distilleries that already finished checkout. */
export class FakeSeats implements FoundingSeats, SeatHolds {
  holds = new Map<string, Date>();
  constructor(public taken = 0) {}
  private others(now: Date, exceptOrg?: string) {
    return [...this.holds].filter(([id, until]) => id !== exceptOrg && until > now).length;
  }
  async count(now: Date, exceptOrg?: string) {
    return { taken: this.taken, held: this.others(now, exceptOrg) };
  }
  async heldBy(orgId: string, now: Date) {
    return (this.holds.get(orgId) ?? new Date(0)) > now;
  }
  async hold(i: { orgId: string; now: Date; until: Date; seats: number }) {
    if (this.taken + this.others(i.now, i.orgId) < i.seats) this.holds.set(i.orgId, i.until);
  }
  async release(orgId: string) {
    this.holds.delete(orgId);
  }
}

/** Records what would have gone to Stripe. */
export class FakeGateway implements PaymentGateway {
  customersCreated: string[] = [];
  checkouts: { customerId: string; priceId: string; trialDays: number; returnUrl: string; expiresAt: Date | null }[] = [];
  cancelled: string[] = [];
  /** What a finished checkout session returns, by session id. */
  sessions = new Map<string, Record<string, unknown>>();

  async createCustomer(input: { orgId: string }) {
    this.customersCreated.push(input.orgId);
    return `cus_${input.orgId}`;
  }
  async embeddedCheckout(input: { customerId: string; priceId: string; trialDays: number; returnUrl: string; expiresAt: Date | null }) {
    this.checkouts.push({ expiresAt: input.expiresAt, customerId: input.customerId, priceId: input.priceId, trialDays: input.trialDays, returnUrl: input.returnUrl });
    return `secret_${input.customerId}`;
  }
  async checkoutSubscription(sessionId: string) {
    return this.sessions.get(sessionId) ?? null;
  }
  trialEnds: { subscriptionId: string; end: Date }[] = [];
  priceChanges: { subscriptionId: string; priceId: string }[] = [];
  async setTrialEnd(subscriptionId: string, end: Date) {
    this.trialEnds.push({ subscriptionId, end });
    return { id: subscriptionId, customer: "cus_1", status: "trialing", trial_end: Math.floor(end.getTime() / 1000), items: { data: [{ price: { id: "price_pro" } }] } };
  }
  async changePrice(subscriptionId: string, priceId: string) {
    this.priceChanges.push({ subscriptionId, priceId });
    return { id: subscriptionId, customer: "cus_1", status: "active", items: { data: [{ price: { id: priceId } }] } };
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
/** Keeps every email instead of sending it. */
export class RecordingMailer implements Mailer {
  sent: Mail[] = [];
  async send(mail: Mail) {
    this.sent.push(mail);
    return true;
  }
}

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
    orgId: "o1",
    paidBy: "u1",
    stripeCustomerId: "cus_1",
    stripeSubscriptionId: "sub_1",
    plan: "pro",
    status: "active",
    currentPeriodEnd: new Date("2026-02-01T00:00:00Z"),
    trialEnd: null,
    cancelAtPeriodEnd: false,
    ...over,
  };
}
