# Try2AT Lab Authoring Guide

Complete step-by-step guide for designing, implementing, verifying, and shipping a commercial-grade security lab from initial proposal to merged Pull Request (`DOC-017` – `DOC-025`).

> Prerequisites: read [INVARIANTS.md](../INVARIANTS.md), [FLAG-SYSTEM.md](../FLAG-SYSTEM.md), and [CONTENT-GOVERNANCE.md](../governance/CONTENT-GOVERNANCE.md).

---

## 1. End-to-End Authoring Workflow (`DOC-018`)

1. **Propose first:** Open a `New Lab Proposal` issue (`.github/ISSUE_TEMPLATE/new_lab.md`) specifying vulnerability class, OWASP/CWE mapping, chapter fit, Class A vs Class B classification, and storefront/HR theme.
2. **Scaffold the lab directory:**
   ```bash
   npx tsx cli/lab.ts create ch02-stored-xss-reviews
   ```
   This generates the required directory structure under `labs/<lab-id>/`:
   - `lab.yaml` — machine-validated lab manifest
   - `seed.ts` — deterministic per-tenant database seed (zero hardcoded flags, zero real PII)
   - `routes.ts` — lab-specific routes with the single intentional vulnerability
   - `brief.md` — concise learner scenario & goal
   - `hints.md` — 5-tier progressive hints (`L0`–`L4`)
   - `verify.intended.ts` — automated end-to-end exploit verification
   - `verify.negative.ts` — tenant isolation & out-of-scope defense verification
3. **Implement the single intentional flaw:** Mark the exact vulnerable line(s) with:
   ```ts
   // VULN(ch02-stored-xss-reviews): intentionally omits HTML encoding on review body
   ```
   Every other security control (parameterized SQL, session binding, CSRF on unrelated endpoints, tenant scoping) MUST remain enabled.
4. **Derive dynamic flags & per-tenant targets:**
   - Compute flags strictly at the reveal point via `flagFor(ctx.secret, tenantId)`.
   - Use `derive`, `deriveInternalPath`, `deriveApiKey`, `deriveVictimRecordId`, or `deriveHiddenAdminEndpoint` from `core/crypto.ts` for target IDs/secrets so learners cannot copy-paste payloads verbatim.
5. **Run the full Verification Gate locally:**
   ```powershell
   npx tsx cli/lab.ts lint
   npm.cmd run verify
   npm.cmd run check:flags
   npm.cmd run typecheck
   npm.cmd test
   ```

---

## 2. `lab.yaml` Specification Reference (`DOC-017`)

Validated strictly by `core/spec.ts` (Zod schema). Unknown keys are rejected.

| Field              | Type                                         | Required | Default      | Example / Notes                                                                                        |
| :----------------- | :------------------------------------------- | :------- | :----------- | :----------------------------------------------------------------------------------------------------- |
| `id`               | `string` (kebab-case `chNN-slug`)            | Yes      | —            | `ch01-orders-idor` (must match directory name)                                                         |
| `title`            | `string`                                     | Yes      | —            | `Order History IDOR`                                                                                   |
| `chapter`          | `string`                                     | Yes      | —            | `ch01-access-control`                                                                                  |
| `topic`            | `string`                                     | Yes      | —            | Matches one of the 31 catalog topic slugs                                                              |
| `difficulty`       | `'apprentice' \| 'practitioner' \| 'expert'` | Yes      | —            | `apprentice`                                                                                           |
| `class`            | `'A' \| 'B'`                                 | Yes      | —            | `'A'` (SQLite tenant) or `'B'` (Docker container — mandatory for RCE/SSTI/OS cmd)                      |
| `template`         | `'shop' \| 'hr' \| 'blog' \| 'custom'`       | Yes      | `'shop'`     | Base application surface                                                                               |
| `theme`            | `string`                                     | No       | `'minimart'` | Distinct storefront palette (`minimart`, `volttech`, `linenloom`, `pageturn`, `tradehub`, `hubmarket`) |
| `modules`          | `string[]`                                   | No       | `[]`         | Enabled shop/HR modules (`orders`, `wallet`, `reviews`, `checkout`, `admin`)                           |
| `tools`            | `string[]`                                   | No       | `[]`         | Built-in Academy tools (`webmail`, `sandbox`, `webhook`)                                               |
| `capstone`         | `boolean`                                    | No       | `false`      | If `true`, masks tags/class, disables L0–L3, locks L4 until solved                                     |
| `tags`             | `string[]`                                   | No       | `[]`         | `['idor', 'access-control', 'owasp-a01']`                                                              |
| `estimatedMinutes` | `number`                                     | No       | `15`         | Expected median solve time for calibration                                                             |

---

## 3. Writing Progressive Hints (`L0`–`L3`) — Good vs Bad (`DOC-019`)

Checked automatically by `cli/lab-hints-lint.ts` (`npx tsx cli/lab.ts lint`).

| Level  | Rule                                                                   | Good Example                                                                                                                                                        | Bad Example (Rejected)                                               |
| :----- | :--------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------- |
| **L0** | Conceptual principle only; no app routes or parameter names            | "Insecure Direct Object References occur when a server uses a user-supplied identifier without verifying object ownership."                                         | "The `/orders/:id` endpoint in MiniMart forgets to check `user_id`." |
| **L1** | Functional area to observe; no vulnerability name or answer            | "Place an order and observe how your browser requests order details from your account history."                                                                     | "This is an IDOR bug — change the order ID to Bob's order."          |
| **L2** | Guiding question ending with `?`; prompts hypothesis testing           | "When you request an order detail page, how does the server know which order belongs to your session?"                                                              | "Change `?id=1001` to `?id=1002` to read another customer's order."  |
| **L3** | Named technique + 1 external reference URL; **ZERO payloads or flags** | "Technique: Horizontal IDOR via predictable numeric object IDs. Reference: https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/" | "Run `curl /api/orders/1002` and grab `FLAG{...}`."                  |

---

## 4. Writing Official `L4` Writeups (`DOC-020`)

Every `L4` section inside `hints.md` MUST include five clearly structured subsections:

1. **Context:** Business feature and expected security invariant.
2. **Observation:** Concrete HTTP requests, responses, or UI clues a learner discovers during recon.
3. **Reasoning:** Why the missing check creates an exploitable trust gap.
4. **Exploitation:** Reproducible step-by-step walkthrough using generic placeholders (`<YOUR_SESSION>`, `<VICTIM_ID>`), never hardcoded flags.
5. **Remediation:** Exact code-level fix (e.g., scoping SQL query with `AND user_id = ?` using session identity) and defense-in-depth notes.

---

## 5. Writing Verification Scripts (`DOC-021`)

Every lab MUST pass the 4-stage verifier (`docs/LAB-VERIFIER.md`):

### `verify.intended.ts` (Exploit Succeeds)

```ts
// 1. Authenticate as the seeded learner account (e.g., alice) in tenant A.
// 2. Execute the intended exploit path.
// 3. Assert the response contains the exact expected dynamic flag: flagFor(secret, tenantA).
```

### `verify.negative.ts` (Boundaries Hold)

```ts
// 1. Assert initial unexploited pages and normal user workflows do NOT leak the flag.
// 2. Assert tenant isolation: tenant A cannot read tenant B's data or retrieve flagFor(secret, tenantB).
// 3. Assert non-target protections remain active (e.g., SQL injection rejected on unrelated endpoints, admin routes reject normal users when admin access is not the lab's flaw).
```

---

## 6. Themes, Modules & App Attack Surfaces (`DOC-022` – `DOC-025`)

### Adding a Visual Theme (`DOC-022`)

- Define CSS custom properties and brand metadata under `apps/lab-shop/themes/`.
- Ensure WCAG 2.1 AA contrast (`>= 4.5:1` text), original lightweight inline SVG logo (`< 16 KB`), and zero external hotlinked images.
- Verify with `apps/lab-shop/themes/theme.test.ts`.

### Adding a Business Module (`DOC-023`)

Checklist before merging a new module under `apps/lab-shop/modules/`:

- [ ] All tables live inside the tenant SQLite connection (`ctx.db`), never process-global memory.
- [ ] All SQL statements use parameterized bindings (`?`) unless explicitly overridden in a lab's `// VULN(...)` block.
- [ ] Module unit tests + cross-tenant isolation test added to `apps/lab-shop/modules/tenant-isolation.test.ts`.
- [ ] Seed helper uses synthetic `.local`/`.test` emails and fictional personas only.

### Available Attack Surfaces

- **Shop Surface (`apps/lab-shop/`, `DOC-024`):** See [SHOP-TEMPLATE.md](../SHOP-TEMPLATE.md) and [MODULES.md](../MODULES.md) — covers auth, catalog, reviews, cart, coupons, checkout, wallet transfers, orders, profile, and admin inventory.
- **Internal HR Portal Surface (`apps/hr-portal/`, `DOC-025`):** See [HR-PORTAL.md](../HR-PORTAL.md) — covers employee directory, org hierarchy, PTO/leave approvals, payroll/payslips, internal documents, and multi-tier RBAC.
