import { beforeEach, describe, expect, it } from "vitest";
import { OAuthRefused, checkRedirectUri, pkceMatches } from "./model";

// Challenge computed independently with Node: sha256(verifier) as base64url.
const VERIFIER = "dBjftJeZ4CVP-mJ92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CHALLENGE = "ngF5GsXcbwljx6u133FFr3Xht9xooA_DuaX_3QwODtc";

describe("given a PKCE challenge made from a verifier", () => {
  describe("when the same verifier comes back", () => {
    let ok: boolean;
    beforeEach(async () => {
      ok = await pkceMatches(VERIFIER, CHALLENGE);
    });
    it("then it matches", () => {
      expect(ok).toBe(true);
    });
  });

  describe("when a different verifier comes back", () => {
    let ok: boolean;
    beforeEach(async () => {
      ok = await pkceMatches(`${VERIFIER.slice(0, -1)}A`, CHALLENGE);
    });
    it("then it is refused", () => {
      expect(ok).toBe(false);
    });
  });
});

describe("given a client registering redirect URIs", () => {
  describe("when one is plain http on another host", () => {
    it("then it is refused", () => {
      expect(() => checkRedirectUri("http://evil.example/cb")).toThrow(OAuthRefused);
    });
  });

  describe("when one is http on this machine", () => {
    it("then it is allowed, for Claude Code and local tools", () => {
      expect(checkRedirectUri("http://localhost:33418/callback")).toBe("http://localhost:33418/callback");
    });
  });

  describe("when one is Claude's https callback", () => {
    it("then it is allowed", () => {
      expect(checkRedirectUri("https://claude.ai/api/mcp/auth_callback")).toBe("https://claude.ai/api/mcp/auth_callback");
    });
  });
});
