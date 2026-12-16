const enc = new TextEncoder();

/** Oldest signature we accept, as Stripe recommends. */
export const TOLERANCE_SECONDS = 300;

/**
 * Checks a Stripe-Signature header against the raw request body, as Stripe documents it:
 * HMAC-SHA256 of "<t>.<body>" with the endpoint secret, compared in constant time,
 * with a timestamp no older than five minutes. https://docs.stripe.com/webhooks#verify-manually
 */
export async function verifyStripeSignature(body: string, header: string | null, secret: string, nowMs = Date.now()): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || sigs.length === 0) return false;
  if (Math.abs(nowMs / 1000 - Number(t)) > TOLERANCE_SECONDS) return false;
  const expected = await sign(`${t}.${body}`, secret);
  return sigs.some((s) => sameText(s, expected));
}

export async function sign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(payload)));
  return [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
