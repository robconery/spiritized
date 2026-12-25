import type { PaymentGateway } from "../../core/billing/ports";

const API = "https://api.stripe.com/v1";
const STRIPE_VERSION = "2026-12-16.endive";

/**
 * Stripe's REST API over plain fetch. No SDK, so nothing Node-only ends up in the Worker.
 * Docs: https://docs.stripe.com/api
 */
export class StripeGateway implements PaymentGateway {
  constructor(private readonly secretKey: string) {}

  private async call<T>(method: "GET" | "POST" | "DELETE", path: string, form?: Record<string, string>): Promise<T> {
    const res = await fetch(`${API}${path}`, {
      method,
      // Pinned so a change to the account's default version can't change what we read.
      headers: { Authorization: `Bearer ${this.secretKey}`, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": STRIPE_VERSION },
      body: form ? new URLSearchParams(form) : undefined,
    });
    const json = (await res.json()) as T & { error?: { message?: string } };
    if (!res.ok) throw new Error(json.error?.message ?? `Stripe answered ${res.status}`);
    return json;
  }

  /** One Stripe customer per company: the distillery is who pays (D-038). */
  async createCustomer(input: { orgId: string; company: string; email: string; name: string }) {
    const c = await this.call<{ id: string }>("POST", "/customers", {
      email: input.email,
      name: input.company,
      ...(input.name ? { "metadata[contact]": input.name } : {}),
      "metadata[org_id]": input.orgId,
    });
    return c.id;
  }

  async embeddedCheckout(input: { customerId: string; orgId: string; userId: string; priceId: string; trialDays: number; returnUrl: string; expiresAt: Date | null }) {
    const s = await this.call<{ client_secret: string }>("POST", "/checkout/sessions", {
      mode: "subscription",
      ui_mode: "embedded_page",
      customer: input.customerId,
      client_reference_id: input.orgId,
      "line_items[0][price]": input.priceId,
      "line_items[0][quantity]": "1",
      "subscription_data[metadata][org_id]": input.orgId,
      "subscription_data[metadata][paid_by]": input.userId,
      ...(input.trialDays > 0 ? { "subscription_data[trial_period_days]": String(input.trialDays) } : {}),
      payment_method_collection: "always",
      // Cards, and Link for saved cards. No buy-now-pay-later or bank debits for a monthly tool (Rob, Dec 18).
      "allowed_payment_method_types[0]": "card",
      "allowed_payment_method_types[1]": "link",
      allow_promotion_codes: "true",
      return_url: input.returnUrl,
      ...(input.expiresAt ? { expires_at: String(Math.floor(input.expiresAt.getTime() / 1000)) } : {}),
    });
    return s.client_secret;
  }

  async checkoutSubscription(sessionId: string) {
    const s = await this.call<{ status: string; subscription: Record<string, unknown> | string | null }>(
      "GET",
      `/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=subscription`,
    );
    return s.status === "complete" && s.subscription && typeof s.subscription === "object" ? s.subscription : null;
  }

  async setTrialEnd(subscriptionId: string, end: Date) {
    return this.call<Record<string, unknown>>("POST", `/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      trial_end: String(Math.floor(end.getTime() / 1000)),
      proration_behavior: "none",
    });
  }

  /** Swaps the one price on a subscription. The new price applies from the next bill, with no proration. */
  async changePrice(subscriptionId: string, priceId: string) {
    const sub = await this.call<{ items: { data: { id: string }[] } }>("GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`);
    const itemId = sub.items.data[0]?.id;
    if (!itemId) throw new Error("That subscription has no item to change.");
    return this.call<Record<string, unknown>>("POST", `/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      "items[0][id]": itemId,
      "items[0][price]": priceId,
      proration_behavior: "none",
    });
  }

  async portalUrl(input: { customerId: string; returnUrl: string }) {
    const s = await this.call<{ url: string }>("POST", "/billing_portal/sessions", {
      customer: input.customerId,
      return_url: input.returnUrl,
    });
    return s.url;
  }

  async cancelNow(subscriptionId: string) {
    await this.call("DELETE", `/subscriptions/${encodeURIComponent(subscriptionId)}`);
  }
}
