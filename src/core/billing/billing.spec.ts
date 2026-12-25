import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../floor/commands";
import { NotAllowed, ReadOnlyCompany, must } from "../tenancy/model";
import { aSubscription, FakeGateway, FakeSeats, FixedClock, FakeSubscriptions, RecordingLogger, RecordingMailer } from "../testing/fakes";
import { ApplyStripeEvent, ConfirmCheckout, OpenBillingPortal, StartCheckout } from "./commands";
import { AlreadySubscribed, BillingOff, CheckoutNotFinished, FOUNDING_SEATS, FoundingFull, TRIAL_DAYS, accessFor, billingView, foundingOffer, syncFromEvent, type StripeEvent } from "./model";
import type { BillingContacts } from "./ports";

const priceIds = { pro: "price_pro" };
const planFor = (id: string) => (id === "price_pro" ? "pro" : null);
const origin = "https://app.test";
const owner: Actor = { orgId: "o1", userId: "u1", name: "Pat", role: "owner" };
const checkout = (subscriptions: FakeSubscriptions, gateway: FakeGateway | null, prices: Record<string, string> = priceIds) =>
  new StartCheckout({ lookup: subscriptions, subscriptions, gateway, priceIds: prices, seats: new FakeSeats(), holds: new FakeSeats(), clock: new FixedClock(new Date("2026-12-25T00:00:00Z")) });
const start = { who: owner, company: "Kauai Spirits", email: "pat@example.com", name: "Pat", origin, planId: "pro" };
const contacts: BillingContacts = { ownerOf: async () => ({ email: "pat@example.com", name: "Pat", company: "Kauai Spirits" }) };
const apply = (subscriptions: FakeSubscriptions, mailer = new RecordingMailer(), log = new RecordingLogger()) =>
  new ApplyStripeEvent({ lookup: subscriptions, subscriptions, priceIds, freePlan: "free", log, contacts, mailer, appName: "Proofline", appUrl: origin, priceLabel: () => "$75" });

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
    it("then the company is on Pro", () => {
      expect(syncFromEvent(subEvent("customer.subscription.updated"), planFor, "free")?.plan).toBe("pro");
    });
    it("then the end of the paid period is kept", () => {
      expect(syncFromEvent(subEvent("customer.subscription.updated"), planFor, "free")?.currentPeriodEnd).toEqual(new Date(1_767_225_600_000));
    });
  });

  describe("given a subscription in its trial", () => {
    it("then the trial's end is kept", () => {
      const event = subEvent("customer.subscription.created", { status: "trialing", trial_end: 1_767_225_600 });
      expect(syncFromEvent(event, planFor, "free")?.trialEnd).toEqual(new Date(1_767_225_600_000));
    });
  });

  describe("given the subscription was deleted", () => {
    it("then the company drops to the free plan", () => {
      expect(syncFromEvent(subEvent("customer.subscription.deleted"), planFor, "free")?.plan).toBe("free");
    });
  });

  describe("given payment never went through", () => {
    it("then the company stays on the free plan", () => {
      expect(syncFromEvent(subEvent("customer.subscription.updated", { status: "incomplete_expired" }), planFor, "free")?.plan).toBe("free");
    });
  });

  describe("given an event we do not act on", () => {
    it("then nothing changes", () => {
      expect(syncFromEvent({ type: "invoice.paid", data: { object: {} } }, planFor, "free")).toBeNull();
    });
  });
});

describe("what a company may do", () => {
  const now = new Date("2026-12-18T00:00:00Z");
  const real = { sample: false, comped: false };

  describe("given the sample distillery", () => {
    it("then it is open", () => {
      expect(accessFor({ sample: true, comped: false }, null, now).writable).toBe(true);
    });
  });
  describe("given a comped company with no subscription", () => {
    it("then it is open", () => {
      expect(accessFor({ sample: false, comped: true }, null, now).writable).toBe(true);
    });
  });
  describe("given a company that never started a trial", () => {
    it("then it is read-only", () => {
      expect(accessFor(real, null, now).state).toBe("unpaid");
    });
  });
  describe("given a company that only linked a Stripe customer", () => {
    it("then it is read-only", () => {
      expect(accessFor(real, aSubscription({ stripeSubscriptionId: null, status: "none" }), now).writable).toBe(false);
    });
  });
  describe("given a trial ending in two and a half days", () => {
    const sub = aSubscription({ status: "trialing", trialEnd: new Date("2026-12-20T12:00:00Z") });
    it("then it is open", () => {
      expect(accessFor(real, sub, now).writable).toBe(true);
    });
    it("then three days are left, counting the part day", () => {
      expect(accessFor(real, sub, now).daysLeft).toBe(3);
    });
  });
  describe("given a card that failed after the trial", () => {
    it("then it is still open while Stripe retries", () => {
      expect(accessFor(real, aSubscription({ status: "past_due" }), now).writable).toBe(true);
    });
  });
  describe("given a cancelled subscription", () => {
    it("then it is read-only", () => {
      expect(accessFor(real, aSubscription({ status: "canceled" }), now).state).toBe("lapsed");
    });
  });
});

describe("acting in a read-only company", () => {
  const readOnly = { role: "owner" as const, readOnly: true };
  describe("when the owner logs work", () => {
    it("then it is refused as read-only", () => {
      expect(() => must(readOnly, "log")).toThrow(ReadOnlyCompany);
    });
  });
  describe("when the owner opens billing", () => {
    it("then it is allowed", () => {
      expect(() => must(readOnly, "billing")).not.toThrow();
    });
  });
  describe("when floor staff open billing", () => {
    it("then their role still can't", () => {
      expect(() => must({ role: "staff", readOnly: true }, "billing")).toThrow(NotAllowed);
    });
  });
});

describe("starting checkout", () => {
  describe("given Stripe keys are missing", () => {
    it("then billing is off", async () => {
      await expect(checkout(new FakeSubscriptions(), null).execute(start)).rejects.toBeInstanceOf(BillingOff);
    });
  });

  describe("given the plan has no price id", () => {
    it("then billing is off", async () => {
      await expect(checkout(new FakeSubscriptions(), new FakeGateway(), {}).execute(start)).rejects.toBeInstanceOf(BillingOff);
    });
  });

  describe("given back office staff", () => {
    it("then they can't start one", async () => {
      await expect(checkout(new FakeSubscriptions(), new FakeGateway()).execute({ ...start, who: { ...owner, role: "bookkeeper" } })).rejects.toBeInstanceOf(NotAllowed);
    });
  });

  describe("given a company that has never paid", () => {
    let gateway: FakeGateway;
    let subscriptions: FakeSubscriptions;
    beforeEach(async () => {
      gateway = new FakeGateway();
      subscriptions = new FakeSubscriptions();
      await checkout(subscriptions, gateway).execute(start);
    });
    it("then the company's Stripe customer is made and linked", async () => {
      expect((await subscriptions.forOrg("o1"))?.stripeCustomerId).toBe("cus_o1");
    });
    it("then the checkout is for the plan's price", () => {
      expect(gateway.checkouts[0].priceId).toBe("price_pro");
    });
    it("then it starts with the free trial", () => {
      expect(gateway.checkouts[0].trialDays).toBe(TRIAL_DAYS);
    });
  });

  describe("given a company whose trial was cancelled", () => {
    it("then it pays from day one", async () => {
      const gateway = new FakeGateway();
      await checkout(new FakeSubscriptions([aSubscription({ status: "canceled" })]), gateway).execute(start);
      expect(gateway.checkouts[0].trialDays).toBe(0);
    });
  });

  describe("given a company already in its trial", () => {
    it("then a second checkout is refused", async () => {
      const cmd = checkout(new FakeSubscriptions([aSubscription({ status: "trialing" })]), new FakeGateway());
      await expect(cmd.execute(start)).rejects.toBeInstanceOf(AlreadySubscribed);
    });
  });
});

describe("opening the billing portal", () => {
  describe("given a company with no billing account", () => {
    it("then there is nothing to manage", async () => {
      const cmd = new OpenBillingPortal({ lookup: new FakeSubscriptions(), gateway: new FakeGateway() });
      await expect(cmd.execute({ who: owner, origin })).rejects.toBeInstanceOf(BillingOff);
    });
  });
});

describe("applying a webhook event", () => {
  describe("given a customer we linked at checkout", () => {
    it("then the company moves to the plan it chose", async () => {
      const subscriptions = new FakeSubscriptions();
      await subscriptions.link({ orgId: "o1", paidBy: "u1", customerId: "cus_1" });
      await apply(subscriptions).execute(subEvent("customer.subscription.created"));
      expect(subscriptions.rows.get("o1")?.plan).toBe("pro");
    });
  });

  describe("given a customer we have never seen", () => {
    it("then a warning is logged", async () => {
      const log = new RecordingLogger();
      await apply(new FakeSubscriptions(), new RecordingMailer(), log).execute(subEvent("customer.subscription.created"));
      expect(log.warnings).toHaveLength(1);
    });
  });

  describe("given Stripe says a trial ends in three days", () => {
    let mailer: RecordingMailer;
    beforeEach(async () => {
      mailer = new RecordingMailer();
      await apply(new FakeSubscriptions([aSubscription({ status: "trialing" })]), mailer).execute(
        subEvent("customer.subscription.trial_will_end", { status: "trialing", trial_end: 1_767_225_600 }),
      );
    });
    it("then the owner is emailed", () => {
      expect(mailer.sent[0]?.to).toBe("pat@example.com");
    });
    it("then the email names the price", () => {
      expect(mailer.sent[0]?.text).toContain("$75 a month");
    });
  });
});

describe("returning from checkout", () => {
  describe("given a finished session", () => {
    it("then the trial is recorded at once", async () => {
      const subscriptions = new FakeSubscriptions();
      await subscriptions.link({ orgId: "o1", paidBy: "u1", customerId: "cus_1" });
      const gateway = new FakeGateway();
      gateway.sessions.set("cs_1", subEvent("x", { status: "trialing", trial_end: 1_767_225_600 }).data.object);
      await new ConfirmCheckout({ gateway, apply: apply(subscriptions) }).execute({ sessionId: "cs_1" });
      expect(subscriptions.rows.get("o1")?.status).toBe("trialing");
    });
  });
  describe("given a session id that isn't one", () => {
    it("then it is refused without asking Stripe", async () => {
      const cmd = new ConfirmCheckout({ gateway: new FakeGateway(), apply: apply(new FakeSubscriptions()) });
      await expect(cmd.execute({ sessionId: "../x" })).rejects.toBeInstanceOf(CheckoutNotFinished);
    });
  });
});

describe("the plan shown on the account page", () => {
  describe("given no subscription row", () => {
    it("then it is the free plan", () => {
      expect(billingView(null, "free").planId).toBe("free");
    });
  });
  describe("given a paid subscription", () => {
    it("then it can be managed in the portal", () => {
      expect(billingView(aSubscription(), "free").canManage).toBe(true);
    });
  });
});

describe("the founding price", () => {
  const now = new Date("2026-12-25T00:00:00Z");
  const prices = { "founding-1": "price_f1", "full-1": "price_u1" };
  const buy = (seats: FakeSeats, gateway = new FakeGateway(), orgId = "o1", planId = "founding-1") =>
    new StartCheckout({ lookup: new FakeSubscriptions(), subscriptions: new FakeSubscriptions(), gateway, priceIds: prices, seats, holds: seats, clock: new FixedClock(now) }).execute({
      ...start,
      who: { ...owner, orgId },
      planId,
    });

  describe("given nine places are taken", () => {
    let seats: FakeSeats;
    beforeEach(() => {
      seats = new FakeSeats(FOUNDING_SEATS - 1);
    });
    it("then the tenth distillery gets a founding checkout", async () => {
      const gateway = new FakeGateway();
      await buy(seats, gateway);
      expect(gateway.checkouts[0].priceId).toBe("price_f1");
    });
    it("then a second distillery is refused while the first is checking out", async () => {
      await buy(seats);
      await expect(buy(seats, new FakeGateway(), "o2")).rejects.toBeInstanceOf(FoundingFull);
    });
    it("then the first can reopen its own checkout", async () => {
      await buy(seats);
      await expect(buy(seats)).resolves.toBeTruthy();
    });
    it("then the checkout closes before the hold does", async () => {
      const gateway = new FakeGateway();
      await buy(seats, gateway);
      expect(Number(gateway.checkouts[0].expiresAt)).toBeLessThan(Number(seats.holds.get("o1")));
    });
    it("then the place is let go when Stripe fails", async () => {
      const gateway = new FakeGateway();
      gateway.embeddedCheckout = async () => {
        throw new Error("Stripe is down");
      };
      await buy(seats, gateway).catch(() => {});
      expect(seats.holds.size).toBe(0);
    });
  });

  describe("given all ten are taken", () => {
    it("then a founding checkout is refused", async () => {
      await expect(buy(new FakeSeats(FOUNDING_SEATS))).rejects.toBeInstanceOf(FoundingFull);
    });
    it("then the full price still sells", async () => {
      const gateway = new FakeGateway();
      await buy(new FakeSeats(FOUNDING_SEATS), gateway, "o1", "full-1");
      expect(gateway.checkouts[0].priceId).toBe("price_u1");
    });
  });

  describe("given one place left and someone checking out with it", () => {
    it("then it still shows as left", () => {
      expect(foundingOffer({ taken: 9, held: 1 }).left).toBe(1);
    });
    it("then nobody else can start on it", () => {
      expect(foundingOffer({ taken: 9, held: 1 }).open).toBe(false);
    });
  });
});
