---
name: bdd-testing
description: The app's BDD test style with Vitest. Load before writing or changing any test. Given/when/then nesting, one assertion per test, fakes over mocks, and where each kind of test lives.
---

# BDD testing

## When to write what
| Phase | Write specs for | Skip for now |
|---|---|---|
| Build (prototype) | rules in `model.ts` that are easy to get wrong: money, dates, limits, permissions. Keep every spec that already exists green | adapters, pages, wiring, exhaustive cases |
| Harden (before launch, the `harden` skill) | every acceptance criterion in the spec, every council finding (repro → failing spec → fix), D1 queries and writers, unhappy paths around money and access | nothing |

The architecture is not something specs check: `bun run arch` does that on every edit.

## Rules
- Given / when / then via nested `describe`. `it` is the "then".
- **One `expect` per `it`.** Need two facts? Two `it`s sharing the same setup.
- Arrange and act in the `beforeEach` of the `when` block. `it` only asserts.
- Test behaviour through public methods. Never test private internals.
- Fakes (hand-written classes implementing the port) over mocking libraries. `vi.fn()` only for "was it called" checks.
- No real network: no live Stripe, Resend or OAuth calls. No shared mutable state between files.

## Shape

```ts
describe("given an account on the free plan with three projects", () => {
  let account: Account;
  beforeEach(() => { account = anAccount().onPlan("free").withProjects(3).build(); });

  describe("when the owner adds a fourth project", () => {
    let result: AddResult;
    beforeEach(() => { result = account.addProject("Fourth"); });

    it("then it is refused", () => {
      expect(result.ok).toBe(false);
    });

    it("then the reason is the plan limit", () => {
      expect(result.reason).toBe("plan-limit");
    });
  });
});
```

## Builders and fakes
- Fakes and test data builders live in `src/core/testing/` (`FakeSubscriptions`, `FixedClock`, `RecordingLogger`, `aSubscription()`). Builders have sensible defaults and take overrides.
- One fake per port, reused everywhere. One fake class may stand in for a lookup and a writer on the same rows.
- A fake must behave like the real adapter on the cases that matter (unique constraints, not-found). Otherwise the test lies.

## Where tests live
| Kind | Location | Runs on |
|---|---|---|
| Domain rules and commands | next to the code: `src/core/<feature>/*.spec.ts` | plain Vitest, fakes only. A command that refuses throws: `await expect(cmd.execute(x)).rejects.toBeInstanceOf(PlanLimitReached)` |
| Adapters that wrap an SDK (email, Stripe webhook) | `src/adapters/<tech>/*.spec.ts` | plain Vitest, the SDK's HTTP layer faked |
| D1 adapters and queries | `src/adapters/d1/*.spec.ts` | a real SQLite with the migrations applied (for example `@cloudflare/vitest-pool-workers` with `applyD1Migrations`) |
| UI components | `*.spec.tsx` | Vitest + Testing Library |

New spec folders must be in the `include` list in `vitest.config.ts`, or they never run.

## Naming
- Files: `<thing>.spec.ts`.
- Describe strings start with `given` / `when`; `it` strings start with `then`.
- Read the tree top-down and it should be a sentence.

## Commands
- `bun run test` all · `bun run test <path>` one file · `bun run test --watch`.
- Never `bun test`: that is Bun's own test runner, not Vitest.
