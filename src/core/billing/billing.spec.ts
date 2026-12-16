import { describe, expect, it } from "vitest";
import { aSubscription, FakeGateway, FakeSubscriptions, RecordingLogger } from "../testing/fakes";
import { ApplyStripeEvent, OpenBillingPortal, StartCheckout } from "./commands";
import { BillingOff, billingView, syncFromEvent, type StripeEvent } from "./model";

const priceIds = { pro: "price_pro" };
const planFor = (id: string) => (id === "price_pro" ? "pro" : null);
const origin = "https://app.test";
const checkout = (subscriptions: FakeSubscriptions, gateway: FakeGateway | null, prices: Record<string, string> = priceIds) =>
  new StartCheckout({ lookup: subscriptions, subscriptions, gateway, priceIds: prices });
const who = { userId: "u1", email: "pat@example.com", name: "Pat", origin };

function subEvent(type: string, over: Record<string, unknown> = {}): StripeEvent {
  return {
    type,
    data: {
      object: {
        id: "sub_1",
        customer: "cus_1",
        status: "active",
        cancel_at_period_end: false,
        items: { data: [{ price: { id: "price_pro" }, current_period_end: 1_767_225_600 }] },
        ...over,
      },
    },
  };
}

describe("reading a Stripe subscription event", () => {
  describe("given an active subscription to the Pro price", () => {
    it("puts the customer on Pro", () => {
      expect(syncFromEvent(subEvent("customer.subscription.updated"), planFor, "free")?.plan).toBe("pro");
    });
    it("keeps the end of the paid period", () => {
      expect(syncFromEvent(subEvent("customer.subscription.updated"), planFor, "free")?.currentPeriodEnd).toEqual(new Date(1_767_225_600_000));
    });
  });

  describe("given the subscription was deleted", () => {
    it("drops the customer to the free plan", () => {
      expect(syncFromEvent(subEvent("customer.subscription.deleted"), planFor, "free")?.plan).toBe("free");
    });
  });

  describe("given payment never went through", () => {
    it("keeps the customer on the free plan", () => {
      expect(syncFromEvent(subEvent("customer.subscription.updated", { status: "incomplete_expired" }), planFor, "free")?.plan).toBe("free");
    });
  });

  describe("given a price that no plan uses", () => {
    it("falls back to the free plan", () => {
      const event = subEvent("customer.subscription.updated", { items: { data: [{ price: { id: "price_other" } }] } });
      expect(syncFromEvent(event, planFor, "free")?.plan).toBe("free");
    });
  });

  describe("given an event we do not act on", () => {
    it("returns nothing", () => {
      expect(syncFromEvent({ type: "invoice.paid", data: { object: {} } }, planFor, "free")).toBeNull();
    });
  });
});

describe("starting checkout", () => {
  describe("given Stripe keys are missing", () => {
    it("says billing is off", async () => {
      const cmd = checkout(new FakeSubscriptions(), null);
      await expect(cmd.execute({ ...who, planId: "pro" })).rejects.toBeInstanceOf(BillingOff);
    });
  });

  describe("given the plan has no price id", () => {
    it("says billing is off", async () => {
      const cmd = checkout(new FakeSubscriptions(), new FakeGateway(), {});
      await expect(cmd.execute({ ...who, planId: "pro" })).rejects.toBeInstanceOf(BillingOff);
    });
  });

  describe("given a user who has never paid", () => {
    const gateway = new FakeGateway();
    const subscriptions = new FakeSubscriptions();
    const cmd = checkout(subscriptions, gateway);
    it("creates their Stripe customer and links it", async () => {
      await cmd.execute({ ...who, planId: "pro" });
      expect((await subscriptions.forUser("u1"))?.stripeCustomerId).toBe("cus_u1");
    });
    it("checks out the plan's price", () => {
      expect(gateway.checkouts[0]).toMatchObject({ customerId: "cus_u1", priceId: "price_pro" });
    });
  });

  describe("given a user who already has a Stripe customer", () => {
    it("reuses it", async () => {
      const gateway = new FakeGateway();
      const cmd = checkout(new FakeSubscriptions([aSubscription()]), gateway);
      await cmd.execute({ ...who, planId: "pro" });
      expect(gateway.customersCreated).toHaveLength(0);
    });
  });
});

describe("opening the billing portal", () => {
  describe("given a user with no billing account", () => {
    it("says there is nothing to manage", async () => {
      const cmd = new OpenBillingPortal({ lookup: new FakeSubscriptions(), gateway: new FakeGateway() });
      await expect(cmd.execute({ userId: "u1", origin })).rejects.toBeInstanceOf(BillingOff);
    });
  });
});

describe("applying a webhook event", () => {
  describe("given a customer we linked at checkout", () => {
    it("moves them to the plan they paid for", async () => {
      const subscriptions = new FakeSubscriptions();
      await subscriptions.link("u1", "cus_1");
      const cmd = new ApplyStripeEvent({ lookup: subscriptions, subscriptions, priceIds, freePlan: "free", log: new RecordingLogger() });
      await cmd.execute(subEvent("customer.subscription.created"));
      expect(subscriptions.rows.get("u1")?.plan).toBe("pro");
    });
  });

  describe("given a customer we have never seen", () => {
    it("logs a warning", async () => {
      const subscriptions = new FakeSubscriptions();
      const log = new RecordingLogger();
      await new ApplyStripeEvent({ lookup: subscriptions, subscriptions, priceIds, freePlan: "free", log }).execute(subEvent("customer.subscription.created"));
      expect(log.warnings).toHaveLength(1);
    });
  });
});

describe("the plan shown on the account page", () => {
  describe("given no subscription row", () => {
    it("is the free plan", () => {
      expect(billingView(null, "free").planId).toBe("free");
    });
  });
  describe("given a cancelled subscription", () => {
    it("is the free plan", () => {
      expect(billingView(aSubscription({ status: "canceled" }), "free").planId).toBe("free");
    });
  });
  describe("given a paid subscription", () => {
    it("can be managed in the portal", () => {
      expect(billingView(aSubscription(), "free").canManage).toBe(true);
    });
  });
});
