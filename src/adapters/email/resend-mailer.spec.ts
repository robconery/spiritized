import { describe, expect, it, vi } from "vitest";
import { ConsoleMailer, ResendMailer } from "./resend-mailer";

const mail = { to: "pat@example.com", subject: "Your code", html: "<p>123456</p>", text: "123456" };
const answering = (status: number) => vi.fn(async () => new Response(status < 300 ? '{"id":"e1"}' : '{"message":"nope"}', { status }));

describe("sending through Resend", () => {
  describe("given Resend accepts the email", () => {
    const fetcher = answering(200);
    const mailer = new ResendMailer("re_test", "App <hi@example.com>", fetcher);
    it("reports it as sent", async () => {
      expect(await mailer.send(mail)).toBe(true);
    });
    it("sends the key as a bearer token", async () => {
      await mailer.send(mail);
      const init = fetcher.mock.calls[0] as unknown as [string, RequestInit];
      expect(new Headers(init[1].headers).get("authorization")).toBe("Bearer re_test");
    });
  });

  for (const status of [401, 403, 422, 429, 500]) {
    describe(`given Resend answers ${status}`, () => {
      it("reports it as not sent", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        expect(await new ResendMailer("re_test", "App <hi@example.com>", answering(status)).send(mail)).toBe(false);
      });
    });
  }

  describe("given Resend cannot be reached", () => {
    it("reports it as not sent", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const offline = vi.fn(async () => { throw new TypeError("fetch failed"); });
      expect(await new ResendMailer("re_test", "App <hi@example.com>", offline).send(mail)).toBe(false);
    });
  });
});

describe("running without a Resend key", () => {
  describe("given the dev server", () => {
    it("prints the email and counts it as sent", async () => {
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      expect(await new ConsoleMailer(true).send(mail)).toBe(true);
      expect(log.mock.calls[0]?.[0]).toContain("123456");
    });
  });
  describe("given production", () => {
    it("reports it as not sent", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect(await new ConsoleMailer(false).send(mail)).toBe(false);
    });
  });
});
