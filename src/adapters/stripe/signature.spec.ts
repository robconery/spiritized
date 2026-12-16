import { describe, expect, it } from "vitest";
import { sign, verifyStripeSignature } from "./signature";

const secret = "whsec_test";
const body = '{"type":"customer.subscription.updated"}';
const now = 1_767_225_600_000;
const t = now / 1000;

const header = async (payload = body, at = t, key = secret) => `t=${at},v1=${await sign(`${at}.${payload}`, key)}`;

describe("checking a Stripe webhook signature", () => {
  describe("given a header Stripe signed for this body", () => {
    it("accepts it", async () => {
      expect(await verifyStripeSignature(body, await header(), secret, now)).toBe(true);
    });
  });
  describe("given the body was changed after signing", () => {
    it("rejects it", async () => {
      expect(await verifyStripeSignature(body.replace("updated", "deleted"), await header(), secret, now)).toBe(false);
    });
  });
  describe("given a header signed with another secret", () => {
    it("rejects it", async () => {
      expect(await verifyStripeSignature(body, await header(body, t, "whsec_other"), secret, now)).toBe(false);
    });
  });
  describe("given a signature older than five minutes", () => {
    it("rejects it", async () => {
      expect(await verifyStripeSignature(body, await header(body, t - 301), secret, now)).toBe(false);
    });
  });
  describe("given no header", () => {
    it("rejects it", async () => {
      expect(await verifyStripeSignature(body, null, secret, now)).toBe(false);
    });
  });
  describe("given no webhook secret is configured", () => {
    it("rejects it", async () => {
      expect(await verifyStripeSignature(body, await header(), "", now)).toBe(false);
    });
  });
});
