import { describe, expect, it } from "vitest";
import { aSubscription, FakeFiles, FakeGateway, FakeSubscriptions, FakeUsers, FixedClock } from "../testing/fakes";
import { DeleteAccount, FinishTour, RenameUser, SetAvatar } from "./commands";
import { InvalidAvatar, InvalidName, MAX_AVATAR_BYTES } from "./model";
import type { TourLog } from "./ports";

describe("deleting an account", () => {
  describe("given a live subscription", () => {
    const gateway = new FakeGateway();
    const users = new FakeUsers();
    const cmd = new DeleteAccount({ users, subscriptions: new FakeSubscriptions([aSubscription()]), gateway, files: new FakeFiles() });
    it("cancels it in Stripe", async () => {
      await cmd.execute({ userId: "u1" });
      expect(gateway.cancelled).toEqual(["sub_1"]);
    });
    it("removes the user", () => {
      expect(users.deleted).toEqual(["u1"]);
    });
  });

  describe("given a subscription that is already cancelled", () => {
    it("does not call Stripe", async () => {
      const gateway = new FakeGateway();
      const subscriptions = new FakeSubscriptions([aSubscription({ status: "canceled" })]);
      await new DeleteAccount({ users: new FakeUsers(), subscriptions, gateway, files: new FakeFiles() }).execute({ userId: "u1" });
      expect(gateway.cancelled).toHaveLength(0);
    });
  });

  describe("given a free user", () => {
    it("removes the user", async () => {
      const users = new FakeUsers();
      await new DeleteAccount({ users, subscriptions: new FakeSubscriptions(), gateway: null, files: new FakeFiles() }).execute({ userId: "u1" });
      expect(users.deleted).toEqual(["u1"]);
    });
  });
});

describe("renaming", () => {
  describe("given extra spaces", () => {
    it("saves the tidy name", async () => {
      const users = new FakeUsers();
      await new RenameUser(users).execute({ userId: "u1", name: "  Pat   Lee " });
      expect(users.names.get("u1")).toBe("Pat Lee");
    });
  });
  describe("given a blank name", () => {
    it("refuses it", async () => {
      await expect(new RenameUser(new FakeUsers()).execute({ userId: "u1", name: "   " })).rejects.toBeInstanceOf(InvalidName);
    });
  });
});

describe("setting a profile picture", () => {
  const png = (bytes = 64) => {
    const body = new Uint8Array(bytes);
    body.set([0x89, 0x50, 0x4e, 0x47]);
    return body.buffer;
  };
  const setup = () => {
    const files = new FakeFiles();
    const users = new FakeUsers();
    return { files, users, cmd: new SetAvatar({ files, users, clock: new FixedClock(new Date(1000)) }) };
  };

  describe("given a PNG", () => {
    const { files, users, cmd } = setup();
    it("stores it where the public can fetch it", async () => {
      await cmd.execute({ userId: "u1", body: png() });
      expect(files.stored.get("public/avatars/u1")?.contentType).toBe("image/png");
    });
    it("points the user at it, with a version so browsers fetch the new one", () => {
      expect(users.images.get("u1")).toBe("/files/avatars/u1?v=1000");
    });
  });

  describe("given a file that only claims to be a picture", () => {
    it("refuses it", async () => {
      const body = new TextEncoder().encode("<script>alert(1)</script>").buffer as ArrayBuffer;
      await expect(setup().cmd.execute({ userId: "u1", body })).rejects.toBeInstanceOf(InvalidAvatar);
    });
  });

  describe("given a picture over the size limit", () => {
    it("stores nothing", async () => {
      const { files, cmd } = setup();
      await cmd.execute({ userId: "u1", body: png(MAX_AVATAR_BYTES + 1) }).catch(() => {});
      expect(files.stored.size).toBe(0);
    });
  });

  describe("given a user id that is not a safe file name", () => {
    it("refuses it", async () => {
      await expect(setup().cmd.execute({ userId: "../u1", body: png() })).rejects.toBeInstanceOf(InvalidAvatar);
    });
  });
});

describe("finishing the walkthrough", () => {
  describe("given someone who just went through it", () => {
    const finished: { userId: string; at: Date }[] = [];
    const tours: TourLog = { finish: async (userId, at) => void finished.push({ userId, at }) };
    const at = new Date("2026-12-18T20:00:00Z");
    it("remembers them with the time they finished", async () => {
      await new FinishTour({ tours, clock: { now: () => at } }).execute({ userId: "u1" });
      expect(finished).toEqual([{ userId: "u1", at }]);
    });
  });
});
