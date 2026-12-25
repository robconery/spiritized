const enc = new TextEncoder();

/**
 * Checks Square's x-square-hmacsha256-signature header: base64 of HMAC-SHA256 over the
 * notification URL followed by the raw body, with the subscription's signature key.
 * https://developer.squareup.com/docs/webhooks/step3validate
 */
export async function verifySquareSignature(i: { body: string; header: string | null; key: string; url: string }): Promise<boolean> {
  if (!i.header || !i.key) return false;
  const expected = enc.encode(await squareSignature(i.url + i.body, i.key));
  const given = enc.encode(i.header.trim());
  // Compared in constant time: how long it takes must not say how much of a guess was right.
  let diff = expected.length ^ given.length;
  for (let n = 0; n < expected.length; n++) diff |= expected[n] ^ (given[n] ?? 0);
  return diff === 0;
}

export async function squareSignature(payload: string, key: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(payload)))));
}
