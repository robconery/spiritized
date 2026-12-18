import { beforeEach, describe, expect, it } from "vitest";
import { ApplyStripeEvent } from "../billing/commands";
import type { AdminInvite } from "./model";
import { aSubscription, FakeGateway, FakeSubscriptions, FixedClock, RecordingLogger, RecordingMailer } from "../testing/fakes";
import { ChangeSize, ExtendTrial, InviteDistillery, SetComped } from "./commands";
import { InvalidAdminRequest, NotAdmin, extendedTrialEnd, overview, type CompanyRow } from "./model";
import type { CompWriter, InviteWriter } from "./ports";

const isAdmin = (e: string) => e === "rob@example.com";
const rob = { email: "rob@example.com" };
const stranger = { email: "pat@example.com" };
const now = new Date("2026-12-18T00:00:00Z");
const clock = new FixedClock(now);
const price = (plan: string) => (plan === "pro" ? 7500 : 0);

class MemoryInvites implements InviteWriter {
  added: AdminInvite[] = [];
  async add(i: AdminInvite) {
    this.added.push(i);
  }
  async accept() {}
}
class MemoryComps implements CompWriter {
  set = new Map<string, boolean>();
  async setComped(orgId: string, comped: boolean) {
    this.set.set(orgId, comped);
  }
}
const ids = { n: 0, next() { return `id${++this.n}`; } };
const apply = (subs: FakeSubscriptions) =>
  new ApplyStripeEvent({
    lookup: subs,
    subscriptions: subs,
    priceIds: { pro: "price_pro", big: "price_big" },
    freePlan: "free",
    log: new RecordingLogger(),
    contacts: { ownerOf: async () => null },
    mailer: new RecordingMailer(),
    appName: "Proofline",
    appUrl: "https://app.test",
    priceLabel: () => null,
  });
const row = (over: Partial<CompanyRow>): CompanyRow => ({ orgId: "o1", name: "Kauai Spirits", createdAt: now, ownerEmail: "pat@example.com", ownerName: "Pat", members: 1, comped: false, sub: null, ...over });

describe("the admin overview", () => {
  const rows = [
    row({ orgId: "a", sub: aSubscription({ status: "active", plan: "pro" }) }),
    row({ orgId: "b", sub: aSubscription({ status: "trialing", plan: "pro", trialEnd: new Date("2026-12-20T00:00:00Z") }) }),
    row({ orgId: "c", sub: aSubscription({ status: "trialing", plan: "pro", trialEnd: new Date("2027-01-30T00:00:00Z") }) }),
    row({ orgId: "d", comped: true }),
    row({ orgId: "e" }),
  ];
  const o = overview(rows, now, price);
  it("then monthly revenue counts only paying companies", () => {
    expect(o.mrrCents).toBe(7500);
  });
  it("then trials are counted apart", () => {
    expect(o.trialCents).toBe(15000);
  });
  it("then only trials ending within a week are listed", () => {
    expect(o.endingSoon.map((t) => t.orgId)).toEqual(["b"]);
  });
  it("then a company that never started is counted as unpaid", () => {
    expect(o.counts.unpaid).toBe(1);
  });
});

describe("adding trial days", () => {
  describe("given a trial that ends in the future", () => {
    it("then the days go on after its end", () => {
      expect(extendedTrialEnd(new Date("2026-12-20T00:00:00Z"), 7, now)).toEqual(new Date("2026-12-27T00:00:00Z"));
    });
  });
  describe("given more than 90 days", () => {
    it("then it is refused", () => {
      expect(() => extendedTrialEnd(now, 120, now)).toThrow(InvalidAdminRequest);
    });
  });
});

describe("inviting a distiller", () => {
  const send = (by = rob, over: Partial<{ email: string; trialDays: number; comped: boolean }> = {}) => {
    const invites = new MemoryInvites();
    const mailer = new RecordingMailer();
    const cmd = new InviteDistillery({ isAdmin, invites, mailer, ids, clock, appName: "Proofline", appUrl: "https://app.test" });
    return { invites, mailer, run: cmd.execute({ by, email: "  Grant@Kauai.Example ", comped: false, trialDays: 30, note: null, ...over }) };
  };

  describe("given someone who isn't an admin", () => {
    it("then it is refused", async () => {
      await expect(send(stranger).run).rejects.toBeInstanceOf(NotAdmin);
    });
  });

  describe("given a 30-day trial invite", () => {
    let invites: MemoryInvites;
    let mailer: RecordingMailer;
    beforeEach(async () => {
      const s = send();
      invites = s.invites;
      mailer = s.mailer;
      await s.run;
    });
    it("then the address is saved tidy", () => {
      expect(invites.added[0].email).toBe("grant@kauai.example");
    });
    it("then the email offers 30 days", () => {
      expect(mailer.sent[0].text).toContain("30 days free");
    });
  });

  describe("given a free invite", () => {
    it("then the email says it's free", async () => {
      const s = send(rob, { comped: true });
      await s.run;
      expect(s.mailer.sent[0].text).toContain("free for you");
    });
  });

  describe("given a trial length that isn't offered", () => {
    it("then it is refused", async () => {
      await expect(send(rob, { trialDays: 45 }).run).rejects.toBeInstanceOf(InvalidAdminRequest);
    });
  });
});

describe("making a company free", () => {
  describe("given an admin", () => {
    it("then the company is comped", async () => {
      const comps = new MemoryComps();
      await new SetComped({ isAdmin, comps, log: new RecordingLogger() }).execute({ by: rob, orgId: "o1", comped: true });
      expect(comps.set.get("o1")).toBe(true);
    });
  });
});

describe("extending a trial", () => {
  describe("given a company in its trial", () => {
    let subs: FakeSubscriptions;
    let gateway: FakeGateway;
    beforeEach(async () => {
      subs = new FakeSubscriptions([aSubscription({ status: "trialing", trialEnd: new Date("2026-12-20T00:00:00Z") })]);
      gateway = new FakeGateway();
      await new ExtendTrial({ isAdmin, lookup: subs, stripe: gateway, apply: apply(subs), clock }).execute({ by: rob, orgId: "o1", days: 7 });
    });
    it("then Stripe gets the new end", () => {
      expect(gateway.trialEnds[0].end).toEqual(new Date("2026-12-27T00:00:00Z"));
    });
    it("then our record has it at once", () => {
      expect(subs.rows.get("o1")?.trialEnd).toEqual(new Date("2026-12-27T00:00:00Z"));
    });
  });
  describe("given a company that already pays", () => {
    it("then it is refused", async () => {
      const subs = new FakeSubscriptions([aSubscription({ status: "active" })]);
      const cmd = new ExtendTrial({ isAdmin, lookup: subs, stripe: new FakeGateway(), apply: apply(subs), clock });
      await expect(cmd.execute({ by: rob, orgId: "o1", days: 7 })).rejects.toBeInstanceOf(InvalidAdminRequest);
    });
  });
});

describe("changing size", () => {
  describe("given a paying company", () => {
    let subs: FakeSubscriptions;
    beforeEach(async () => {
      subs = new FakeSubscriptions([aSubscription({ status: "active", plan: "pro" })]);
      await new ChangeSize({ isAdmin, lookup: subs, stripe: new FakeGateway(), apply: apply(subs), priceIds: { pro: "price_pro", big: "price_big" } }).execute({ by: rob, orgId: "o1", planId: "big" });
    });
    it("then it is on the new size", () => {
      expect(subs.rows.get("o1")?.plan).toBe("big");
    });
  });
  describe("given the size it already has", () => {
    it("then it is refused", async () => {
      const subs = new FakeSubscriptions([aSubscription({ status: "active", plan: "pro" })]);
      const cmd = new ChangeSize({ isAdmin, lookup: subs, stripe: new FakeGateway(), apply: apply(subs), priceIds: { pro: "price_pro" } });
      await expect(cmd.execute({ by: rob, orgId: "o1", planId: "pro" })).rejects.toBeInstanceOf(InvalidAdminRequest);
    });
  });
});
