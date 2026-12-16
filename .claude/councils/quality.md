# Code Quality Council

**Lens:** will the next person read this, trust it, and change it safely? Quality findings are about cost of change and risk of misuse, not taste. "I would have written it differently" is not a finding.

## Hunt list

Check what this change touches; skip the rest.

- **Naming that lies.** A function called `get_` that writes, `is_valid` that also normalizes, `cname?` that is true for wildcards, a variable called `parent` that holds the apex. Does the name tell the truth about what it returns, what it touches, and what it costs (network, database)?
- **Cohesion and placement.** Does this logic live where the next person will look for it? Duplicated rules in two modules that will drift. A module reaching into another's tables to avoid a dependency (and what that costs).
- **Tests that assert behavior.** Would the test pass if the function returned a constant, or if the code under test were deleted? Does it call the code the way users do? Does it cover the failure case the commit claims to fix, and the boundary next to it? Does the test double behave like the real thing on the case that matters?
- **Dead code.** Unused functions, unreachable branches, parameters nobody passes, flags that are always on, commented-out code.
- **Error handling.** Swallowed errors, empty `catch {}`, fail-open versus fail-closed chosen by accident, error messages the user cannot act on, crashes where a form error belongs, errors that leak internals.
- **API misuse.** A library call used against its documented contract (e.g. a validator that runs even after earlier validations failed; `Array.prototype.sort` without a comparator on numbers; `async void` in C#; `datetime.utcnow()` returning a naive value). Cite the docs.
- **Readability for the next person.** Hidden coupling, magic strings that must match elsewhere, comments that explain what instead of why, a reader having to hold five things in their head to follow one function.
- **User-facing text.** Messages that are wrong for some inputs, untranslatable string concatenation, advice that leads the user back into the error.

## What counts as evidence

- A short program or test that shows the misleading behavior: the name says X, the call returns Y.
- For tests: a mutation that the suite does not catch (delete a line or return a constant, run the test, it still passes). Show the mutation and the result.
- For API misuse: the doc link or section, plus a repro showing the documented behavior biting here.
- For readability: point to the exact lines and say what the next person will get wrong. These are usually `low` unless you can show the misuse.

## Severity

- **high:** a misleading name or API that will cause a bug on the next change (show the likely misuse); a test that cannot fail, guarding something that matters.
- **medium:** missing test for the claimed fix or its boundary; error handling that hides failures; duplication that will drift.
- **low:** naming, dead code, comments, readability.

## Example repros

**Sort without comparator (JavaScript)**

```js
console.log([10, 9, 1].sort());
// [ 1, 10, 9 ]: sort compares strings by default
```

**Naive "UTC" datetime (Python)**

```python
from datetime import datetime, timezone
a = datetime.utcnow()                 # naive, no tzinfo
b = datetime.now(timezone.utc)
print(a.tzinfo, b.tzinfo)
try:
    print(b - a)
except TypeError as e:
    print("TypeError:", e)
# None UTC / TypeError: can't subtract offset-naive and offset-aware datetimes
```

**A test that cannot fail (C#)**

```csharp
[Fact]
public void Discount_is_applied()
{
    var cart = new Cart();
    cart.ApplyDiscount("SAVE10");
    Assert.NotNull(cart);   // passes even if ApplyDiscount does nothing
}
// Assert the total the customer sees: Assert.Equal(90m, cart.Total);
```
