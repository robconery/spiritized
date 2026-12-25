import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";

const ORIGIN = "https://floor.test";
type Handler = (e: unknown) => void;

/** The real service worker, with a fake cache and network. */
function wake(network: (path: string) => Response | Promise<Response>) {
  const handlers: Record<string, Handler> = {};
  const stores = new Map<string, Map<string, Response>>();
  const path = (r: string | { url: string }) => new URL(typeof r === "string" ? r : r.url, ORIGIN).pathname;
  const open = async (name: string) => {
    const s = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, s);
    return { match: async (r: string) => s.get(path(r))?.clone(), put: async (r: string, res: Response) => void s.set(path(r), res), keys: async () => [...s.keys()].map((p) => ({ url: ORIGIN + p })), delete: async (r: { url: string }) => s.delete(path(r)) };
  };
  const caches = { open, delete: async (n: string) => stores.delete(n), match: async (r: string, o: { cacheName: string }) => stores.get(o.cacheName)?.get(path(r))?.clone() };
  class Res extends Response {
    static redirect(url: string, status?: number) {
      return Response.redirect(new URL(url, ORIGIN), status);
    }
  }
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self: { location: { origin: ORIGIN }, addEventListener: (n: string, h: Handler) => (handlers[n] = h) }, caches, clients: {}, Response: Res, URL, setTimeout, fetch: async (r: string | { url: string }) => network(path(r)) });
  const get = async (p: string, mode = "cors", method = "GET") => {
    let answer: Promise<Response> | undefined;
    const waits: Promise<unknown>[] = [];
    handlers.fetch({ request: { url: ORIGIN + p, method, mode }, respondWith: (r: Promise<Response>) => (answer = r), waitUntil: (w: Promise<unknown>) => waits.push(w) });
    const res = await answer;
    await Promise.all(waits);
    return res;
  };
  return { get, kept: () => [...stores.values()].flatMap((s) => [...s.keys()]) };
}

const page = () => new Response('<script src="/_next/static/a.js"></script>', { headers: { "content-type": "text/html" } });

describe("given the floor's service worker", () => {
  let online: boolean;
  let signedIn: boolean;
  let sw: ReturnType<typeof wake>;
  beforeEach(() => {
    online = signedIn = true;
    sw = wake((p) => {
      if (!online) throw new TypeError("no network");
      if (p === "/app/floor") return signedIn ? page() : ({ type: "opaqueredirect", clone: () => ({ type: "opaqueredirect" }) } as Response);
      return new Response("x");
    });
  });

  for (const [p, mode] of [["/api/auth/get-session"], ["/mcp"], ["/api/stripe/webhook"], ["/admin", "navigate"], ["/app", "navigate"], ["/app/ledger", "navigate"], ["/app/floor/sync"], ["/files/avatars/u1"], ["/app/floor?_rsc=1"]] as const)
    it(`when ${p} is asked for, then it stays out of the way`, async () => {
      expect(await sw.get(p, mode)).toBeUndefined();
    });

  it("when something is posted to the floor, then it stays out of the way", async () => {
    expect(await sw.get("/app/floor", "navigate", "POST")).toBeUndefined();
  });

  describe("when the floor was opened once and the network is gone", () => {
    beforeEach(async () => {
      await sw.get("/app/floor", "navigate");
      online = false;
    });
    it("then the floor opens", async () => {
      expect(await (await sw.get("/app/floor", "navigate"))?.text()).toContain("a.js");
    });
    it("then its scripts load", async () => {
      expect((await sw.get("/_next/static/a.js"))?.ok).toBe(true);
    });
    it("then a tank's label leads to the floor", async () => {
      expect((await sw.get("/app/floor/v_1", "navigate"))?.headers.get("location")).toBe(`${ORIGIN}/app/floor`);
    });
  });

  describe("when the floor was opened once and the person is signed out since", () => {
    beforeEach(async () => {
      await sw.get("/app/floor", "navigate");
      signedIn = false;
      await sw.get("/app/floor", "navigate");
    });
    it("then the page is forgotten", () => {
      expect(sw.kept()).not.toContain("/app/floor");
    });
  });

  describe("when the floor was never opened and there is no network", () => {
    it("then it says what to do", async () => {
      online = false;
      expect(await (await sw.get("/app/floor", "navigate"))?.text()).toContain("Open the floor once with a signal");
    });
  });
});
