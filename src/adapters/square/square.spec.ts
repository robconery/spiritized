import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectionRefused, NeedsReconnect, TryLater } from "../../core/connections/model";
import { squareSignature, verifySquareSignature } from "./signature";
import { SquareApi, SquareOAuth, toOrder } from "./square";

describe("checking Square's signature", () => {
  const url = "https://proofline.tools/api/square/webhook";
  const body = '{"merchant_id":"M1","type":"payment.updated"}';
  const key = "signature-key";
  let header: string;
  beforeEach(async () => {
    header = await squareSignature(url + body, key);
  });
  it("given the address and raw body Square signed, then it passes", async () => {
    expect(await verifySquareSignature({ body, header, key, url })).toBe(true);
  });
  it("given a known key and text, then the signature is the one openssl makes", async () => {
    // printf 'https://example.com/hook{"hello":"world"}' | openssl dgst -sha256 -hmac asdf1234 -binary | base64
    expect(await squareSignature('https://example.com/hook{"hello":"world"}', "asdf1234")).toBe("pscZG80ZlVoHZRTwUTbVUKZ9hgX3R2dhTf733QdyeHs=");
  });
  it("given one changed character in the body, then it fails", async () => {
    expect(await verifySquareSignature({ body: body.replace("M1", "M2"), header, key, url })).toBe(false);
  });
  it("given another address, then it fails", async () => {
    expect(await verifySquareSignature({ body, header, key, url: `${url}/` })).toBe(false);
  });
  it("given the start of the right signature, then it fails", async () => {
    expect(await verifySquareSignature({ body, header: header.slice(0, 10), key, url })).toBe(false);
  });
  it("given no header, then it fails", async () => {
    expect(await verifySquareSignature({ body, header: null, key, url })).toBe(false);
  });
  it("given no key set on the server, then it fails even for a signature made with an empty key", async () => {
    expect(await verifySquareSignature({ body, header, key: "", url })).toBe(false);
  });
});

/** Answers in order and remembers what was asked. */
function fakeFetch(...answers: { status?: number; json?: unknown }[]) {
  const asked: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    asked.push({ url, init });
    const a = answers.shift() ?? { status: 500 };
    return new Response(JSON.stringify(a.json ?? {}), { status: a.status ?? 200 });
  });
  return asked;
}
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("signing in to Square", () => {
  const o = { appId: "app", appSecret: "shh", redirectUrl: "https://proofline.tools/api/square/callback" };
  it("given production, then the address asks for a fresh sign-in", () => {
    expect(new URL(new SquareOAuth({ ...o, env: "production" }).urlFor("s1")).searchParams.get("session")).toBe("false");
  });
  it("given the sandbox, then it leaves that out, because the sandbox doesn't take it", () => {
    expect(new URL(new SquareOAuth({ ...o, env: "sandbox" }).urlFor("s1")).searchParams.has("session")).toBe(false);
  });
  it("then it asks only to read", () => {
    expect(new URL(new SquareOAuth({ ...o, env: "production" }).urlFor("s1")).searchParams.get("scope")).toBe("MERCHANT_PROFILE_READ ITEMS_READ ORDERS_READ PAYMENTS_READ");
  });
  it("given a code, then the merchant comes back with the tokens", async () => {
    fakeFetch({ json: { access_token: "a", token_type: "bearer", expires_at: "2027-01-23T20:00:00Z", merchant_id: "M1", refresh_token: "r" } });
    expect(await new SquareOAuth({ ...o, env: "sandbox" }).exchange("c")).toEqual({ access: "a", refresh: "r", expiresAt: new Date("2027-01-23T20:00:00Z"), refreshExpiresAt: null, externalId: "M1" });
  });
  it("given a used code, then the person is asked to start again", async () => {
    fakeFetch({ status: 401, json: { message: "Authorization code is already claimed" } });
    await expect(new SquareOAuth({ ...o, env: "sandbox" }).exchange("c")).rejects.toBeInstanceOf(ConnectionRefused);
  });
  it("given a revoked refresh token, then the connection needs making again", async () => {
    fakeFetch({ status: 401 });
    await expect(new SquareOAuth({ ...o, env: "sandbox" }).refresh("r")).rejects.toBeInstanceOf(NeedsReconnect);
  });
  it("when disconnecting, then the app secret goes in Square's own Client header", async () => {
    const asked = fakeFetch({ json: { success: true } });
    await new SquareOAuth({ ...o, env: "sandbox" }).revoke({ access: "a" });
    expect((asked[0].init.headers as Record<string, string>).Authorization).toBe("Client shh");
  });
});

describe("reading from Square", () => {
  const api = new SquareApi("sandbox");
  it("given items with variations over two pages, then every variation comes back", async () => {
    const obj = (id: string, sku: string) => ({ type: "ITEM", id: `I${id}`, item_data: { name: "Silver Rum", variations: [{ type: "ITEM_VARIATION", id, item_variation_data: { item_id: `I${id}`, name: "750 mL", sku, price_money: { amount: 2400, currency: "USD" } } }] } });
    fakeFetch({ json: { objects: [obj("V1", "SLR-750")], cursor: "next" } }, { json: { objects: [obj("V2", "")] } });
    expect(await api.items("t")).toEqual([
      { variationId: "V1", name: "Silver Rum", variation: "750 mL", sku: "SLR-750", priceCents: 2400 },
      { variationId: "V2", name: "Silver Rum", variation: "750 mL", sku: null, priceCents: 2400 },
    ]);
  });
  it("given an order Square doesn't know, then nothing", async () => {
    fakeFetch({ status: 404, json: { errors: [{ code: "NOT_FOUND" }] } });
    expect(await api.order("t", "O1")).toBeNull();
  });
  it("given a rate limit, then it says to try later", async () => {
    fakeFetch({ status: 429, json: { errors: [{ code: "RATE_LIMITED" }] } });
    await expect(api.order("t", "O1")).rejects.toBeInstanceOf(TryLater);
  });
  it("when catching up, then the sort matches the date filter, as Square requires", async () => {
    const asked = fakeFetch({ json: {} });
    await api.changed("t", { locationIds: ["L1"], since: new Date("2026-12-01T00:00:00Z"), cursor: null });
    expect(JSON.parse(String(asked[0].init.body)).query).toEqual({
      filter: { state_filter: { states: ["COMPLETED", "CANCELED"] }, date_time_filter: { updated_at: { start_at: "2026-12-01T00:00:00.000Z" } } },
      sort: { sort_field: "UPDATED_AT", sort_order: "ASC" },
    });
  });
});

describe("a refund order from Square", () => {
  // Shape from developer.squareup.com/docs/orders-api/order-returns-exchanges.
  const refund = { id: "R1", location_id: "L1", state: "COMPLETED", version: 2, closed_at: "2026-12-24T03:00:00Z", returns: [{ uid: "ret", source_order_id: "O1", return_line_items: [{ uid: "x", source_line_item_uid: "l1", catalog_object_id: "V1", quantity: "1", name: "Silver Rum", variation_name: "750 mL" }] }] };
  it("then its lines are returns", () => {
    expect(toOrder(refund).lines).toEqual([{ uid: "ret.x", kind: "return", variationId: "V1", name: "Silver Rum, 750 mL", qty: 1 }]);
  });
  it("given the sale itself lists the same return, then it isn't counted there too", () => {
    expect(toOrder({ ...refund, id: "O1", line_items: [{ uid: "l1", catalog_object_id: "V1", quantity: "2" }] }).lines.map((l) => l.kind)).toEqual(["sale"]);
  });
});
