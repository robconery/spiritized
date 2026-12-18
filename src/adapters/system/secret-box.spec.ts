import { describe, expect, it } from "vitest";
import { AesSecretBox } from "./secret-box";

describe("sealing a key", () => {
  const key = "sk-ant-api03-secret-value";
  describe("given the same server secret", () => {
    it("then it opens to the key", async () => {
      const box = new AesSecretBox("a-long-server-secret-for-tests");
      expect(await box.open(await box.seal(key))).toBe(key);
    });
    it("then the sealed text does not contain the key", async () => {
      expect(await new AesSecretBox("a-long-server-secret-for-tests").seal(key)).not.toContain("secret-value");
    });
  });
  describe("given a different server secret", () => {
    it("then it cannot be opened", async () => {
      const sealed = await new AesSecretBox("a-long-server-secret-for-tests").seal(key);
      await expect(new AesSecretBox("another-server-secret-entirely").open(sealed)).rejects.toThrow();
    });
  });
});
