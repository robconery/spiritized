import { beforeEach, describe, expect, it } from "vitest";
import { bearer, hashKey } from "./model";

describe("given an Authorization header", () => {
  describe("when it carries one of our keys as a Bearer token", () => {
    let token: string | null;
    beforeEach(() => {
      token = bearer("Bearer sk_sp_abc123");
    });
    it("then the key is read", () => {
      expect(token).toBe("sk_sp_abc123");
    });
  });

  describe("when it carries someone else's token", () => {
    let token: string | null;
    beforeEach(() => {
      token = bearer("Bearer ghp_notours");
    });
    it("then it is ignored", () => {
      expect(token).toBeNull();
    });
  });

  describe("when it is missing", () => {
    it("then there is no key", () => {
      expect(bearer(null)).toBeNull();
    });
  });
});

describe("given a key", () => {
  describe("when it is hashed twice", () => {
    let a: string;
    let b: string;
    beforeEach(async () => {
      a = await hashKey("sk_sp_same");
      b = await hashKey("sk_sp_same");
    });
    it("then the hashes match, so a lookup by hash finds it", () => {
      expect(a).toBe(b);
    });
  });
});
