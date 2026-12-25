import { beforeEach, describe, expect, it } from "vitest";
import { ConnectionRefused, NeedsReconnect } from "../../core/connections/model";
import { NotAllowed } from "../../core/tenancy/model";
import { connectedWorld, hasConnectionTables } from "./testing/connected";

describe.runIf(hasConnectionTables)("connecting an account with a sign-in", () => {
  let w: ReturnType<typeof connectedWorld>;
  beforeEach(() => {
    w = connectedWorld();
  });
  const begin = async (org = "a") => new URL(await w.start.execute({ who: w.owner(org), provider: "square" })).searchParams.get("state") as string;
  const finish = (state: string, user = "u-a") => w.finish.execute({ provider: "square", user: { id: user, name: "Someone" }, state, code: "c1", externalId: null });

  describe("given an owner who pressed Connect", () => {
    let state: string;
    beforeEach(async () => {
      state = await begin();
    });

    describe("when Square sends them back", () => {
      beforeEach(async () => {
        await finish(state);
      });
      it("then the company is connected to their Square account", async () => {
        expect((await w.lookup.forOrg("a", "square"))?.externalId).toBe("M1");
      });
      it("then the token is stored sealed", async () => {
        expect((await w.lookup.forOrg("a", "square"))?.sealedAccess).toBe("sealed(access-1)");
      });
      it("then the same address can't be used again", async () => {
        await expect(finish(state)).rejects.toBeInstanceOf(ConnectionRefused);
      });
      it("then another company sees no connection", async () => {
        expect(await w.lookup.forOrg("b", "square")).toBeNull();
      });
    });

    it("then a state nobody issued is refused", async () => {
      await expect(finish("made-up")).rejects.toBeInstanceOf(ConnectionRefused);
    });
    it("then someone else can't finish it", async () => {
      await expect(finish(state, "u-b")).rejects.toBeInstanceOf(ConnectionRefused);
    });
    it("then it is no good for the other provider", async () => {
      await expect(w.finish.execute({ provider: "quickbooks", user: { id: "u-a", name: "A" }, state, code: "c", externalId: "R1" })).rejects.toBeInstanceOf(ConnectionRefused);
    });
    it("then it runs out after ten minutes", async () => {
      w.clock.forward(11);
      await expect(finish(state)).rejects.toBeInstanceOf(ConnectionRefused);
    });
    it("then two tabs finishing at once spend the code once", async () => {
      await Promise.allSettled([finish(state), finish(state)]);
      expect(w.desks.square.desk.exchanged).toHaveLength(1);
    });
    it("then someone who lost the owner role can't finish it", async () => {
      w.sqlite.exec("update membership set role = 'staff' where user_id = 'u-a'");
      await expect(finish(state)).rejects.toBeInstanceOf(NotAllowed);
    });
  });

  it("then the back office can't start a connection", async () => {
    await expect(w.start.execute({ who: { ...w.owner(), role: "bookkeeper" }, provider: "square" })).rejects.toBeInstanceOf(NotAllowed);
  });

  describe("given one company holds a Square account", () => {
    beforeEach(() => w.connect("square", "a"));

    it("then a second company can't connect the same one", async () => {
      await expect(w.connect("square", "b")).rejects.toBeInstanceOf(ConnectionRefused);
    });
    it("then refusing the second company leaves the first one's access alone", async () => {
      await w.connect("square", "b").catch(() => undefined);
      expect(w.desks.square.desk.revoked).toEqual([]);
    });

    describe("when the owner disconnects", () => {
      it("then access is revoked at Square", async () => {
        await w.disconnect.execute({ who: w.owner(), provider: "square" });
        expect(w.desks.square.desk.revoked).toEqual(["refresh-1"]);
      });
      it("then the tokens are gone", async () => {
        await w.disconnect.execute({ who: w.owner(), provider: "square" });
        expect(await w.lookup.forOrg("a", "square")).toBeNull();
      });
      it("then the tokens go even when Square can't be reached", async () => {
        w.desks.square.desk.down = true;
        await w.disconnect.execute({ who: w.owner(), provider: "square" });
        expect(await w.lookup.forOrg("a", "square")).toBeNull();
      });
      it("then the owner is told to check Square when it didn't confirm", async () => {
        w.desks.square.desk.down = true;
        expect(await w.disconnect.execute({ who: w.owner(), provider: "square" })).toContain("connected apps");
      });
      it("then a company whose plan lapsed can still do it", async () => {
        await w.disconnect.execute({ who: { ...w.owner(), readOnly: true }, provider: "square" });
        expect(await w.lookup.forOrg("a", "square")).toBeNull();
      });
    });
  });
});

describe.runIf(hasConnectionTables)("keeping a token fresh", () => {
  let w: ReturnType<typeof connectedWorld>;
  const open = () => w.access.execute({ orgId: "a", provider: "quickbooks" });
  beforeEach(async () => {
    w = connectedWorld();
    await w.connect("quickbooks", "a", "R1");
  });

  describe("given a token with time left", () => {
    it("then it is used as it is", async () => {
      expect(await open()).toBe("access-1");
    });
  });

  describe("given an expired token", () => {
    beforeEach(() => w.clock.forward(61));

    it("then five requests at once refresh it once", async () => {
      await Promise.all([open(), open(), open(), open(), open()]);
      expect(w.desks.quickbooks.desk.refreshes).toBe(1);
    });
    it("then every one of them gets the new token", async () => {
      expect(new Set(await Promise.all([open(), open(), open()]))).toEqual(new Set(["access-2"]));
    });
    it("then the refresh token stored is the one that still works", async () => {
      await Promise.all([open(), open(), open()]);
      expect((await w.lookup.forOrg("a", "quickbooks"))?.sealedRefresh).toBe(`sealed(${w.desks.quickbooks.desk.live})`);
    });
    it("then a refresh that crashed frees the connection for the next one", async () => {
      w.sqlite.prepare("update connection set claim = 'crashed', claim_until = ?").run(w.clock.now().getTime() - 1);
      expect(await open()).toBe("access-2");
    });
    it("then a late answer from a crashed refresh can't put its token back", async () => {
      await open();
      const { D1RefreshLease } = await import("./connections");
      await new D1RefreshLease(w.db).keep({ orgId: "a", provider: "quickbooks", claim: "crashed", sealedAccess: "old", sealedRefresh: "old", expiresAt: new Date(0), refreshExpiresAt: null });
      expect((await w.lookup.forOrg("a", "quickbooks"))?.sealedAccess).toBe("sealed(access-2)");
    });

    describe("when the provider refuses the refresh token", () => {
      beforeEach(() => {
        w.desks.quickbooks.desk.live = "something-else";
      });
      it("then the caller is told to connect again", async () => {
        await expect(open()).rejects.toBeInstanceOf(NeedsReconnect);
      });
      it("then the connection is marked broken", async () => {
        await open().catch(() => undefined);
        expect((await w.lookup.forOrg("a", "quickbooks"))?.broken).toContain("Connect it again");
      });
    });

    describe("when the provider is down", () => {
      it("then the connection isn't marked broken", async () => {
        w.desks.quickbooks.desk.down = true;
        await open().catch(() => undefined);
        expect((await w.lookup.forOrg("a", "quickbooks"))?.broken).toBeNull();
      });
    });
  });
});
