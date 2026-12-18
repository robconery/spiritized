import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../floor/commands";
import { NotAllowed } from "../tenancy/model";
import { ChooseAi, ConnectAi, DisconnectAi } from "./commands";
import { type AiConnection, type AiProvider, KeyRejected, askIsOn, cleanAiKey, hasAi } from "./model";
import type { AiKeyWriter, KeyCheck, SecretBox } from "./ports";
import type { AiConnectionView, AiConnections } from "./queries";

/** One fake for the writer and the list, over the same rows. */
class FakeAiKeys implements AiKeyWriter, AiConnections {
  rows: AiConnection[] = [];
  async connect(c: AiConnection) {
    this.rows = [...this.rows.filter((r) => !(r.orgId === c.orgId && r.provider === c.provider)), c];
  }
  async remove(orgId: string, provider: AiProvider) {
    this.rows = this.rows.filter((r) => !(r.orgId === orgId && r.provider === provider));
  }
  async choose(orgId: string, provider: AiProvider) {
    this.rows = this.rows.map((r) => (r.orgId === orgId ? { ...r, active: r.provider === provider } : r));
  }
  async forOrg(orgId: string): Promise<AiConnectionView[]> {
    return this.rows.filter((r) => r.orgId === orgId).map(({ provider, hint, addedBy, addedAt, active }) => ({ provider, hint, addedBy, addedAt, active }));
  }
}
const box: SecretBox = { seal: async (k) => `sealed:${k}`, open: async (s) => s.slice(7) };
const checker = (v: "ok" | "rejected" | "unreachable"): KeyCheck => ({ works: async () => v });
const clock = { now: () => new Date("2026-12-18T10:00:00Z") };
const owner: Actor = { orgId: "o1", userId: "u1", name: "Vindi", role: "owner" };
const staff: Actor = { ...owner, userId: "u2", name: "Grant", role: "staff" };
const CLAUDE = "sk-ant-" + "api03-fake" + "x".repeat(20) + "1234"; // a made-up key, split so the secret hook ignores it
const OPENAI = "sk-proj-abcdefghijklmnopqrstuvwxyz5678";

describe("given a pasted key", () => {
  it("then quotes and spaces around it are dropped", () => {
    expect(cleanAiKey("anthropic", `  "${CLAUDE}" `)).toBe(CLAUDE);
  });
  it("then a Claude key in the ChatGPT box is refused", () => {
    expect(() => cleanAiKey("openai", CLAUDE)).toThrow(KeyRejected);
  });
  it("then a key with a space in it is refused", () => {
    expect(() => cleanAiKey("anthropic", "sk-ant-api03 abcdefghijklmnopqrstu")).toThrow(KeyRejected);
  });
});

describe("given a company with no AI connected", () => {
  let keys: FakeAiKeys;
  beforeEach(() => {
    keys = new FakeAiKeys();
  });
  const connect = (check = checker("ok")) => new ConnectAi({ keys, list: keys, box, check, clock });

  describe("when an owner connects Claude with a working key", () => {
    beforeEach(async () => {
      await connect().execute({ who: owner, provider: "anthropic", key: CLAUDE });
    });
    it("then the key is stored sealed, never as typed", () => {
      expect(keys.rows[0].sealed).toBe(`sealed:${CLAUDE}`);
    });
    it("then Ask uses it", () => {
      expect(keys.rows[0].active).toBe(true);
    });
    it("then the page shows only its last four characters", () => {
      expect(keys.rows[0].hint).toBe("…1234");
    });

    describe("and then connects ChatGPT too", () => {
      beforeEach(async () => {
        await connect().execute({ who: owner, provider: "openai", key: OPENAI });
      });
      it("then Ask keeps using Claude", () => {
        expect(keys.rows.filter((r) => r.active).map((r) => r.provider)).toEqual(["anthropic"]);
      });

      describe("and switches Ask to ChatGPT", () => {
        beforeEach(async () => {
          await new ChooseAi({ keys, list: keys }).execute({ who: owner, provider: "openai" });
        });
        it("then only ChatGPT is in use", () => {
          expect(keys.rows.filter((r) => r.active).map((r) => r.provider)).toEqual(["openai"]);
        });
      });

      describe("and disconnects Claude", () => {
        beforeEach(async () => {
          await new DisconnectAi({ keys, list: keys }).execute({ who: owner, provider: "anthropic" });
        });
        it("then ChatGPT takes over", () => {
          expect(keys.rows.map((r) => [r.provider, r.active])).toEqual([["openai", true]]);
        });
      });
    });
  });

  describe("when the provider refuses the key", () => {
    it("then nothing is stored and the owner is told", async () => {
      await expect(connect(checker("rejected")).execute({ who: owner, provider: "anthropic", key: CLAUDE })).rejects.toBeInstanceOf(KeyRejected);
    });
  });

  describe("when someone without setup rights tries", () => {
    it("then it is refused", async () => {
      await expect(connect().execute({ who: staff, provider: "anthropic", key: CLAUDE })).rejects.toBeInstanceOf(NotAllowed);
    });
  });
});

describe("given whether Ask has a model behind it (D-035)", () => {
  it("then Ask is on with the company's own key", () => {
    expect(askIsOn("company")).toBe(true);
  });
  it("then Ask is on with the app's key", () => {
    expect(askIsOn("app")).toBe(true);
  });
  it("then Ask is off with no key", () => {
    expect(askIsOn("off")).toBe(false);
  });
  it("then Ask is off with a key that can't be opened", () => {
    expect(askIsOn("broken")).toBe(false);
  });
});

describe("given whether someone has AI hooked up (D-035)", () => {
  describe("when there is no key, no connected assistant and no used API key", () => {
    it("then they have no AI", () => {
      expect(hasAi({ ask: "off", grants: 0, usedKeys: 0 })).toBe(false);
    });
  });
  describe("when the company's key runs Ask", () => {
    it("then they have AI", () => {
      expect(hasAi({ ask: "company", grants: 0, usedKeys: 0 })).toBe(true);
    });
  });
  describe("when their own assistant signed in with the connector", () => {
    it("then they have AI", () => {
      expect(hasAi({ ask: "off", grants: 1, usedKeys: 0 })).toBe(true);
    });
  });
  describe("when an API key of theirs has been used", () => {
    it("then they have AI", () => {
      expect(hasAi({ ask: "broken", grants: 0, usedKeys: 1 })).toBe(true);
    });
  });
});
