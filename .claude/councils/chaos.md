# Chaos Council

**Lens:** what breaks on the inputs and timings nobody tried? An ordinary review gives the author the review they expected. This council finds what they did not think to ask about, and shows it failing.

Ask what each value represents: a timestamp, an amount, a name, an ID. What is it really, in which unit, zone, encoding or currency, and who promised that? Ambiguous types are bugs waiting for a calendar.

## Hunt list

Most reviews skip these, and they break in production. Check what this change touches.

- **Time:** time zones, daylight-saving gaps and overlaps, "store UTC" for future local events, midnight and month ends, leap days, `now()` called twice, server versus user zone, date-only versus instant.
- **Numbers:** binary floating point for money, rounding mode, integer overflow, division by zero, minor units (cents) versus major, currency mixing, negative zero, `NaN` comparisons.
- **Text:** Unicode normalization and combining characters, case mapping with the Turkish i, string length versus bytes versus graphemes, trimming, line endings, emoji in names, culture-sensitive comparison and sorting, internationalized domain names.
- **Boundaries:** empty, one, many, maximum; off-by-one; null or missing; duplicates; pagination edges; the first and last run; protocol limits (a DNS label is at most 63 bytes, an email local part 64).
- **State:** mutation of shared or cached objects, race conditions and retries, idempotency of webhooks and jobs, partial failure halfway through, ordering assumptions, check-then-act without a constraint.
- **The outside world:** DNS, HTTP and email do not behave like the test double. Wildcards, timeouts, SERVFAIL, redirects, records that change after the check.
- **Validation order:** does a later check run on input an earlier check already refused?

Security and performance belong to their own councils; if you trip over one, cite it there rather than duplicating.

## What counts as evidence

The shortest complete program or test that fails, run, with its real output. One idea per repro. If the repro needs project code, copy only the files it needs into a temp dir. If it needs the network, say so and say what you queried.

## Severity

- **critical:** data loss, money wrong, or a crash on a common path.
- **high:** wrong results customers see on a plausible input.
- **medium:** wrong results on an uncommon but real input; a confusing failure where a clear one was possible.
- **low:** a crash or wrong message on an input few will type; cosmetic wrongness.

## Extra section

The Chaos Council adds **"You didn't ask, but"**: one thing beyond the diff, such as a better API, a design smell, the same bug arriving by another road, or a test that should exist, with why.

## Example repros

**Floating point money (TypeScript)**

```ts
console.log(0.1 + 0.2 === 0.3, 0.1 + 0.2);
// false 0.30000000000000004: keep money in integer cents, as Stripe does
```

**Length is not what the user sees (TypeScript)**

```ts
const name = "👩‍💻 Zoë";
console.log(name.length, [...new Intl.Segmenter().segment(name)].length);
// 9 5: a "max 5 characters" check on .length rejects a 5-character name
```

**Webhook delivered twice (Vitest shape, needs the app)**

```ts
describe("given a checkout.session.completed event", () => {
  describe("when Stripe delivers it twice", () => {
    beforeEach(async () => { await handle(event); await handle(event); });
    it("then the account has one subscription", () => {
      expect(fakeSubscriptions.count(accountId)).toBe(1); // fails with 2 if the handler is not idempotent
    });
  });
});
```
