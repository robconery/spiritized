import type { SecretBox } from "../../core/ai/ports";

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/**
 * AES-256-GCM with a key derived (HKDF-SHA-256) from a server secret. Sealed values look like
 * `v1.<iv>.<ciphertext>`; the version lets the scheme change without breaking stored keys.
 */
export class AesSecretBox implements SecretBox {
  private key?: Promise<CryptoKey>;
  constructor(private readonly secret: string) {
    if (secret.length < 16) throw new Error("The key-sealing secret must be at least 16 characters.");
  }

  private aes() {
    this.key ??= (async () => {
      const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(this.secret), "HKDF", false, ["deriveKey"]);
      return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("proofline-ai-keys"), info: new TextEncoder().encode("v1") }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    })();
    return this.key;
  }

  async seal(plain: string) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await this.aes(), new TextEncoder().encode(plain)));
    return `v1.${b64(iv)}.${b64(ct)}`;
  }

  async open(sealed: string) {
    const [v, iv, ct] = sealed.split(".");
    if (v !== "v1" || !iv || !ct) throw new Error("Unknown sealed key format.");
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await this.aes(), unb64(ct));
    return new TextDecoder().decode(pt);
  }
}
