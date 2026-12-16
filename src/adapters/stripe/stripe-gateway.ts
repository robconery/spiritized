import type { PaymentGateway } from "../../core/billing/ports";

const API = "https://api.stripe.com/v1";

/**
 * Stripe's REST API over plain fetch. No SDK, so nothing Node-only ends up in the Worker.
 * Docs: https://docs.stripe.com/api
 */
export class StripeGateway implements PaymentGateway {
  constructor(private readonly secretKey: string) {}

  private async call<T>(method: "POST" | "DELETE", path: string, form?: Record<string, string>): Promise<T> {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.secretKey}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form ? new URLSearchParams(form) : undefined,
    });
    const json = (await res.json()) as T & { error?: { message?: string } };
    if (!res.ok) throw new Error(json.error?.message ?? `Stripe answered ${res.status}`);
    return json;
  }

  async createCustomer(input: { userId: string; email: string; name: string }) {
    const c = await this.call<{ id: string }>("POST", "/customers", {
      email: input.email,
      ...(input.name ? { name: input.name } : {}),
      "metadata[user_id]": input.userId,
    });
    return c.id;
  }

  async checkoutUrl(input: { customerId: string; userId: string; priceId: string; successUrl: string; cancelUrl: string }) {
    const s = await this.call<{ url: string }>("POST", "/checkout/sessions", {
      mode: "subscription",
      customer: input.customerId,
      client_reference_id: input.userId,
      "line_items[0][price]": input.priceId,
      "line_items[0][quantity]": "1",
      "subscription_data[metadata][user_id]": input.userId,
      allow_promotion_codes: "true",
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
    });
    return s.url;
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
