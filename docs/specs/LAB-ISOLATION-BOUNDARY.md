# Lab Isolation Boundary & Off-Limits Security Specification (`SPL-024`)

> **Enforced by:** `apps/lab-shop/server.ts`, `apps/lab-shop/tenant.ts`, `core/crypto.ts`, `cli/harness.ts`

Every Try2AT lab is intentionally vulnerable **only** along a single, bounded educational flaw. All platform isolation boundaries remain strictly enforced and are automatically verified by Stage 4 of the Auto Lab Verifier (`VER-026`..`VER-032`).

---

## 1. One-Way Trust Boundary (`portal -> lab`)

```text
  [ Try2AT Portal (holds MASTER_SECRET) ]
         |
         |  derives per-lab LAB_SECRET = HMAC(MASTER_SECRET, "lab:" + labId)
         |  issues short-lived launch token = sign(LAB_SECRET, { uid, lab: labId }, ttl)
         v
  [ Lab Runtime (holds ONLY LAB_SECRET — NEVER MASTER_SECRET) ]
         |
         |  /enter verifies token -> sets signed HttpOnly cookie { tenant: uid }
         |  opens isolated SQLite DB for sha256(tenant) (or :memory: map entry)
         |  computes flag on demand: flagFor(LAB_SECRET, s.tenant)
         v
  [ Learner Browser ]
```

### Mandatory Boundary Rules

1. **Zero `MASTER_SECRET` in lab runtimes (`FLG-021`):** `apps/lab-shop/server.ts` fails closed at startup (`throw new Error`) if `process.env.MASTER_SECRET` is present in its environment.
2. **Per-lab cryptographic isolation:** Compromise of one lab's `LAB_SECRET` cannot forge launch tokens or flags for any other lab.
3. **One-way communication:** Labs never read portal Firestore collections, user password hashes, or other tenants' sessions. Any optional telemetry (`activity`, `capstone-step`) uses dedicated narrow internal tokens.
4. **No cross-tenant shared mutable state:** Inventory, coupons, order counters, emails, sandbox responses, webhook events, and `solved` markers live strictly inside the tenant's SQLite database (`req.db`), never in process-global arrays or maps.

---

## 2. Isolation Classes (`A | B | C | D`)

| Class | Runtime Model                       | Isolation Guarantee                                                                                                                 | Flag Strategy                            |
| ----- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| **A** | Shared multi-tenant Express runtime | Hard per-tenant SQLite file or `:memory:` DB keyed solely by signed cookie `s.tenant`                                               | `hmac` (`flagFor(LAB_SECRET, s.tenant)`) |
| **B** | Per-session ephemeral container     | Dedicated non-root container (`VER-032`), read-only rootfs, CPU/RAM cgroup caps (`lab.yaml#resources`), `network: none \| internal` | `container-env`                          |
| **C** | Browser / client-side sandbox       | Origin-isolated client execution with zero backend secrets                                                                          | `hmac`                                   |
| **D** | Stateless / serverless HTTP handler | Pure request-scoped state (`:memory:` LRU+TTL), zero disk persistence                                                               | `hmac`                                   |

---

## 3. Off-Limits Code Zones (`SPL-024`)

Lab authors **MUST NEVER** weaken, bypass, or modify any of the following components when authoring a vulnerability:

| Off-Limits Component              | Path                                                                 | Why It Is Untouchable                                                                                |
| --------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Tenant Repository & DB Router** | `apps/lab-shop/tenant.ts` (`Tenants`)                                | Weakening DB scoping leaks Tenant A's data or flag to Tenant B.                                      |
| **Tenant Session Guard**          | `ctx.needTenant` (`apps/lab-shop/lab-router.ts`)                     | Tenant ID must come exclusively from the HMAC-signed session cookie, never query/body/header params. |
| **Launch Token Verification**     | `GET /enter` (`lab-router.ts`)                                       | Must always validate HMAC signature, TTL expiration, and `token.lab === spec.id`.                    |
| **Cryptographic Primitives**      | `core/crypto.ts` (`flagFor`, `labSecret`, `verifyFlag`, `safeEqual`) | Ensures timing-safe validation and prevents cross-user/cross-lab flag oracle leaks.                  |
| **Secret Guard & Redaction**      | `apps/lab-shop/server.ts` (`MASTER_SECRET` guard, `redactSecrets`)   | Prevents secret leakage in error stacks and misconfigured deployments.                               |
| **Per-Tenant Seed Randomizer**    | `derive(secret, ...)` in `seed.ts`                                   | Prevents learners from sharing raw IDs or passwords across tenant instances.                         |
| **Flag Submission Verifier**      | `POST /api/submit-flag`                                              | Must always validate against `verifyFlagWithLabSecret(secret, s.tenant, submitted)` only.            |

---

## 4. Verification Guarantee

Every Pull Request and scheduled verifier run enforces these isolation invariants automatically:

- `npm run check:flags` scans the repository for hardcoded flags, client-bundle imports of `core/crypto.ts`, and `flagFor` calls in seed files.
- `npm run verify` executes Stage 4 (`runCrossTenantIsolationCheck`) against every Class A lab, proving Tenant B can never read, submit, or reset Tenant A's state.
