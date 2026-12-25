import { ConnectionRefused, NeedsReconnect, TryLater } from "../../core/connections/model";
import type { SignInLink, TokenDesk } from "../../core/connections/ports";
import type { SquareOrder } from "../../core/square/model/sales";
import type { SquareCatalog, SquareSales } from "../../core/square/ports";

export type SquareEnv = "sandbox" | "production";
export const SQUARE_HOSTS: Record<SquareEnv, string> = { sandbox: "https://connect.squareupsandbox.com", production: "https://connect.squareup.com" };
/** Pinned, so a change to the app's default version can't change what we read. */
const SQUARE_VERSION = "2026-12-16";
/** Read only. Orders and payments bring the sales, items and locations are for the setup. */
export const SQUARE_SCOPES = ["MERCHANT_PROFILE_READ", "ITEMS_READ", "ORDERS_READ", "PAYMENTS_READ"];
/** Square wants its notices answered within ten seconds. */
const TIMEOUT_MS = 8_000;

type Reply = { status: number; json: Record<string, unknown> };

async function send(url: string, init: RequestInit): Promise<Reply> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", "Square-Version": SQUARE_VERSION, ...init.headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new TryLater("Square didn't answer. Try again in a minute.");
  }
  if (res.status === 429 || res.status >= 500) throw new TryLater("Square is busy. Try again in a minute.");
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

const problem = (r: Reply) => {
  const e = (r.json.errors as { code?: string; detail?: string }[] | undefined)?.[0];
  return new Error(`Square answered ${r.status}${e?.code ? ` ${e.code}` : ""}${e?.detail ? `: ${e.detail}` : ""}`);
};

/** Square's OAuth endpoints. https://developer.squareup.com/docs/oauth-api/overview */
export class SquareOAuth implements TokenDesk, SignInLink {
  constructor(private readonly o: { env: SquareEnv; appId: string; appSecret: string; redirectUrl: string }) {}

  urlFor(state: string) {
    const q = new URLSearchParams({ client_id: this.o.appId, scope: SQUARE_SCOPES.join(" "), state, redirect_uri: this.o.redirectUrl });
    // Square requires session=false in production and doesn't support it in the sandbox.
    if (this.o.env === "production") q.set("session", "false");
    return `${SQUARE_HOSTS[this.o.env]}/oauth2/authorize?${q}`;
  }

  exchange(code: string) {
    return this.tokens({ grant_type: "authorization_code", code, redirect_uri: this.o.redirectUrl }, () => new ConnectionRefused("Square didn't accept that sign-in. Press Connect again."));
  }

  refresh(refreshToken: string) {
    return this.tokens({ grant_type: "refresh_token", refresh_token: refreshToken }, () => new NeedsReconnect("Square refused the refresh token."));
  }

  async revoke(t: { access: string }) {
    const r = await send(`${SQUARE_HOSTS[this.o.env]}/oauth2/revoke`, { method: "POST", headers: { Authorization: `Client ${this.o.appSecret}` }, body: JSON.stringify({ client_id: this.o.appId, access_token: t.access }) });
    if (r.status === 401 || r.status === 404) throw new NeedsReconnect("Square no longer knows that token.");
    if (r.status !== 200) throw problem(r);
  }

  private async tokens(grant: Record<string, string>, refused: () => Error) {
    const r = await send(`${SQUARE_HOSTS[this.o.env]}/oauth2/token`, { method: "POST", body: JSON.stringify({ client_id: this.o.appId, client_secret: this.o.appSecret, ...grant }) });
    const j = r.json as { access_token?: string; refresh_token?: string; expires_at?: string; merchant_id?: string };
    if (r.status !== 200 || !j.access_token || !j.refresh_token || !j.expires_at) throw refused();
    return { access: j.access_token, refresh: j.refresh_token, expiresAt: new Date(j.expires_at), refreshExpiresAt: null, externalId: j.merchant_id ?? null };
  }
}

type Line = { uid?: string; catalog_object_id?: string; quantity?: string; name?: string; variation_name?: string };
type RawOrder = { id: string; location_id: string; state?: string; version?: number; created_at?: string; updated_at?: string; closed_at?: string; line_items?: Line[]; returns?: { uid?: string; source_order_id?: string; return_line_items?: Line[] }[] };

/** A Square Order as core reads it. https://developer.squareup.com/reference/square/objects/Order */
export function toOrder(o: RawOrder): SquareOrder {
  const line = (l: Line, kind: "sale" | "return", uid: string) => ({ uid, kind, variationId: l.catalog_object_id ?? null, name: [l.name, l.variation_name].filter(Boolean).join(", ") || "Custom amount", qty: Number(l.quantity ?? 0) });
  const at = new Date(o.closed_at ?? o.created_at ?? o.updated_at ?? 0);
  return {
    id: o.id,
    locationId: o.location_id,
    state: o.state ?? "OPEN",
    version: o.version ?? 1,
    at,
    changedAt: new Date(o.updated_at ?? at),
    lines: [
      ...(o.line_items ?? []).map((l, n) => line(l, "sale", l.uid ?? `n${n}`)),
      // A refund makes an order of its own that names the sale. A return listed on the sale itself is the same refund seen twice.
      ...(o.returns ?? []).filter((r) => r.source_order_id !== o.id).flatMap((r, k) => (r.return_line_items ?? []).map((l, n) => line(l, "return", `${r.uid ?? `r${k}`}.${l.uid ?? `n${n}`}`))),
    ],
  };
}

/** Square's Catalog, Locations and Orders APIs, reading only. */
export class SquareApi implements SquareCatalog, SquareSales {
  constructor(private readonly env: SquareEnv) {}

  private async call(access: string, method: "GET" | "POST", path: string, body?: unknown): Promise<Reply> {
    const r = await send(`${SQUARE_HOSTS[this.env]}/v2${path}`, { method, headers: { Authorization: `Bearer ${access}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401 || r.status === 403) throw new NeedsReconnect("Square refused the access token.");
    if (r.status !== 200 && r.status !== 404) throw problem(r);
    return r;
  }

  async locations(access: string) {
    const r = await this.call(access, "GET", "/locations");
    return ((r.json.locations as { id: string; name?: string; timezone?: string; status?: string }[] | undefined) ?? []).map((l) => ({ id: l.id, name: l.name ?? "Unnamed location", timezone: l.timezone ?? "UTC", active: l.status !== "INACTIVE" }));
  }

  async items(access: string) {
    const out = [];
    let cursor: string | undefined;
    // 100 items a page. Fifty pages is far past any distillery's menu.
    for (let page = 0; page < 50; page++) {
      const r = await this.call(access, "GET", `/catalog/list?${new URLSearchParams({ types: "ITEM", ...(cursor ? { cursor } : {}) })}`);
      type Variation = { id: string; is_deleted?: boolean; item_variation_data?: { name?: string; sku?: string; price_money?: { amount?: number } } };
      for (const o of (r.json.objects as { is_deleted?: boolean; item_data?: { name?: string; is_archived?: boolean; variations?: Variation[] } }[] | undefined) ?? []) {
        if (o.is_deleted || o.item_data?.is_archived) continue;
        for (const v of o.item_data?.variations ?? []) {
          if (v.is_deleted) continue;
          const d = v.item_variation_data;
          out.push({ variationId: v.id, name: o.item_data?.name ?? "Unnamed item", variation: d?.name ?? "", sku: d?.sku?.trim() || null, priceCents: d?.price_money?.amount ?? null });
        }
      }
      cursor = r.json.cursor as string | undefined;
      if (!cursor) break;
    }
    return out;
  }

  async order(access: string, orderId: string) {
    const r = await this.call(access, "GET", `/orders/${encodeURIComponent(orderId)}`);
    return r.status === 404 || !r.json.order ? null : toOrder(r.json.order as RawOrder);
  }

  async changed(access: string, q: { locationIds: string[]; since: Date; cursor: string | null }) {
    const r = await this.call(access, "POST", "/orders/search", {
      location_ids: q.locationIds,
      limit: 100,
      ...(q.cursor ? { cursor: q.cursor } : {}),
      query: { filter: { state_filter: { states: ["COMPLETED", "CANCELED"] }, date_time_filter: { updated_at: { start_at: q.since.toISOString() } } }, sort: { sort_field: "UPDATED_AT", sort_order: "ASC" } },
    });
    return { orders: ((r.json.orders as RawOrder[] | undefined) ?? []).map(toOrder), cursor: (r.json.cursor as string | undefined) ?? null };
  }
}
