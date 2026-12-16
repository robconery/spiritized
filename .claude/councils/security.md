# Security Council

**Lens:** who can do something they should not, and with which input? Anchored in web standards: every finding maps to the **OWASP Top 10:2025**, and its evidence and fix point at the **OWASP ASVS 5.0** requirement and the relevant **OWASP Cheat Sheet**, with links.

Concrete, not theoretical. A finding shows something actually broken: a failing test, a request that succeeds when it should not, or an exploit sketch precise enough to run. "This could be vulnerable" is a Hunch.

The Theorist in this council cites the OWASP Top 10 category and the ASVS requirement (chapter and requirement number, e.g. "ASVS 5.0 V8 Authorization"), not abstract theory.

References:
- Top 10:2025: https://top10.owasp.org/2025/
- ASVS 5.0.0: https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en (project page https://asvs.owasp.org/)
- Cheat sheets: https://cheatsheetseries.owasp.org/index.html

## Hunt list: OWASP Top 10:2025 checklist

Check what this change touches; skip the rest. Cheat sheet links are relative to `https://cheatsheetseries.owasp.org/cheatsheets/`.

- [ ] **A01 Broken Access Control** ([page](https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/); ASVS V8 Authorization; [Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)). Authorization on *every* path: background jobs, staff consoles, API routes and MCP tools, server actions, websocket events, bulk, export, transfer and restore paths that skip the create checks. Check before work, not after. Tenant scoping on reads and writes. IDs from the client are claims (IDOR). **SSRF (CWE-918) and CSRF (CWE-352) live here in 2025:** any server-side fetch or DNS lookup of a user-chosen host, internal addresses (`127.0.0.1`, `169.254.169.254`, `::1`, `10/8`), redirects, rebinding ([SSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)); state-changing requests without a token or SameSite cookies, CORS reflecting any origin with credentials ([CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)).
- [ ] **A02 Security Misconfiguration** ([page](https://top10.owasp.org/2025/A02_2025-Security_Misconfiguration/); ASVS V13 Configuration). Debug on in prod, verbose errors, default credentials, permissive CORS, missing security headers, open admin routes.
- [ ] **A03 Software Supply Chain Failures** ([page](https://top10.owasp.org/2025/A03_2025-Software_Supply_Chain_Failures/); ASVS V15). New dependencies: pinned, maintained, from the expected registry? Lockfile changed without reason? Install scripts?
- [ ] **A04 Cryptographic Failures** ([page](https://top10.owasp.org/2025/A04_2025-Cryptographic_Failures/); ASVS V11 Cryptography, V14 Data Protection; [Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)). Secrets in code, logs, errors, URLs or client bundles; tokens compared with `==` instead of constant time; weak hashing for passwords; homemade crypto.
- [ ] **A05 Injection** ([page](https://top10.owasp.org/2025/A05_2025-Injection/); ASVS V1 Encoding and Sanitization; [SQL Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html), [Input Validation](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html)). SQL by interpolation, shell commands, templates, unescaped HTML (XSS), CRLF in headers, regex from input (ReDoS), path traversal. **Model (LLM) input and output** are untrusted data: no tool calls, SQL, shell or HTML built from them unchecked; prompt injection through stored content ([LLM Prompt Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)).
- [ ] **A06 Insecure Design** ([page](https://top10.owasp.org/2025/A06_2025-Insecure_Design/); ASVS V2 Validation and Business Logic; [Denial of Service](https://cheatsheetseries.owasp.org/cheatsheets/Denial_of_Service_Cheat_Sheet.html)). Missing **rate limits** on login, reset, signup, invites, sending, verification and anything that costs money or makes outbound calls. Business-logic abuse: check-then-act races, limits enforced only in the UI.
- [ ] **A07 Authentication Failures** ([page](https://top10.owasp.org/2025/A07_2025-Authentication_Failures/); ASVS V6 Authentication, V7 Session Management). Session fixation, no re-auth for sensitive changes, tokens that never expire, reset tokens surviving a password change, enumeration via different messages or timings.
- [ ] **A08 Software or Data Integrity Failures** ([page](https://top10.owasp.org/2025/A08_2025-Software_or_Data_Integrity_Failures/); ASVS V4 API and Web Service; [Deserialization](https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html)). **Webhooks:** signature verified on the raw body, timestamp tolerance, replay protection. **Deserialization:** `pickle`, `BinaryFormatter`, `:erlang.binary_to_term` without `[:safe]`, YAML tags, `__proto__` in JSON merges, `String.to_atom` on input.
- [ ] **A09 Security Logging and Alerting Failures** ([page](https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures/); ASVS V16). Security-relevant actions (role change, domain claim, key creation, staff action) leave no audit record; or the log holds secrets or personal data.
- [ ] **A10 Mishandling of Exceptional Conditions** ([page](https://top10.owasp.org/2025/A10_2025-Mishandling_of_Exceptional_Conditions/); ASVS V16; [Error Handling](https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html)). Fail open versus fail closed chosen by accident, crashes an attacker can trigger on demand, stack traces to the user, errors from a dependency treated as "allowed".

## What counts as evidence

- **A failing test or script** that performs the forbidden action (as the wrong user, with the wrong input) and shows it succeeding.
- **A failing request:** method, path, headers, body, who sends it, and the response that proves the break.
- **An exploit sketch** when running it is unsafe or impossible: the exact steps, precise enough for someone else to run against a local copy. Mark it `ran it: no`, and confidence `likely` at most.
- Never run an exploit against production or a shared environment. Never pull real data to prove a point.

Every finding states: `OWASP: A0x:2025 <name>`, `ASVS: <chapter/requirement>`, `Cheat sheet: <link>`. If you cannot demonstrate it, it goes to Hunches, still mapped, with what would confirm it.

## Severity

- **critical:** unauthenticated or cross-tenant access to data or money; remote code execution; secret leaked publicly.
- **high:** an authenticated user acts outside their role or account; stored XSS; SSRF reaching internal services.
- **medium:** abuse that costs money or reputation (no rate limit on sending); enumeration; an attacker-triggerable crash.
- **low:** hardening with a demonstrated but minor effect.

## Example repros

**Path traversal, A05 (Python)**

```python
import os.path
base = "/srv/uploads"
name = "../../etc/passwd"           # from the request
print(os.path.normpath(os.path.join(base, name)))
# /etc/passwd
```
Fix: resolve, then require the result to start with `base + os.sep`.

**Prototype pollution, A08 (JavaScript)**

```js
const merge = (t, s) => { for (const k in s) typeof s[k] === "object" ? merge(t[k] ??= {}, s[k]) : (t[k] = s[k]); return t; };
merge({}, JSON.parse('{"__proto__": {"isAdmin": true}}'));
console.log({}.isAdmin);
// true
```
Fix: skip `__proto__`, `constructor`, `prototype`, or merge into `Object.create(null)`.

**Server action trusts a client id, A01 (TypeScript, Vitest shape: needs the app)**

```ts
describe("given a project owned by another account", () => {
  describe("when a signed-in user calls deleteProject with its id", () => {
    beforeEach(async () => { await deleteProject({ projectId: othersProject.id }); });
    it("then the project still exists", async () => {
      expect(await projects.byId(othersProject.id)).not.toBeNull(); // fails: the action never checked ownership
    });
  });
});
```
Fix: the command takes the session's account id and the query filters by it; ids from the client are claims.
