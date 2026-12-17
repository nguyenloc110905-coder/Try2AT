# Multi-Tenant Isolation Model & Threat Boundary (`TEN-001` – `TEN-050`)

This document specifies **Invariant 6 (Hard Tenant Boundary)** for all Try2AT Class A labs running on `apps/lab-shop`.

---

## 1. Hard Boundary vs. Soft Boundary (`TEN-001`, `TEN-050`)

Every Class A lab hosts **two** distinct security boundaries:

| Boundary                                  | Scope                                                                       | Rule                                                                                                                | May a lab intentionally weaken it?                                                                                                           |
| ----------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hard Boundary (Platform Isolation)**    | Learner A (`tenant_A`) ↔ Learner B (`tenant_B`), Lab X ↔ Lab Y              | Cryptographically & physically enforced by platform infrastructure (`Tenants`, `TenantRepo`, HMAC session cookies). | **NEVER.** Violating this is a critical platform vulnerability.                                                                              |
| **Soft Boundary (In-Lab Business Logic)** | Demo Actor `alice` ↔ Demo Victim `bob` / `admin` **within the same tenant** | Enforced by default in `shop-routes.ts` and `tenant-repo.ts`.                                                       | **YES — exactly one mechanism per lab** (e.g., omitting `user_id = s.actor` in `ch01-orders-idor` while staying strictly inside `s.tenant`). |

### Key Rule for Lab Authors

- You MAY disable a single application-level check between demo users inside a learner's tenant (for example: IDOR between `alice` and `bob`, missing admin role check on `/admin-console`, missing payment step verification in `/checkout/confirm`, or disabling HTML escaping on a single review field in an XSS lab).
- You MUST NEVER read `tenantId` from `req.query`, `req.body`, `req.params`, or client headers (`x-tenant-id`).
- You MUST NEVER share mutable global state, caches, rate-limit buckets, uploaded files, or SQLite rows across tenants.

---

## 2. Double Defense-in-Depth Architecture

`apps/lab-shop` enforces tenant isolation at **four** independent layers:

### Layer 1: Cryptographically Bound Session Cookies (`TEN-007`, `TEN-018`, `TEN-046`)

- Learners enter a lab via `GET /enter?token=<signed_launch_token>` signed with the lab-specific `labSecret` (never `MASTER_SECRET`, per `FLG-021`).
- `/enter` validates:
  1. Valid HMAC-SHA256 signature & non-expired token (`verify()`).
  2. `token.lab === spec.id`.
  3. `isValidTenantId(token.uid)` matching `^[a-zA-Z0-9_-]{1,64}$` (rejects path traversal `..`, `/`, `\`, null bytes, spaces, or overlong strings).
- `setSess()` issues an `HttpOnly; SameSite=Lax` cookie (`sess_<lab_id>` in multi-lab mode) whose signed payload embeds **`{ tenant, lab: spec.id, actor?, exp }`**.
- `getSess()` rejects any cookie where:
  - HMAC verification fails,
  - `payload.lab !== spec.id` (blocks cross-lab cookie replay even if renamed), or
  - `payload.tenant` fails `TENANT_ID_RE`.

### Layer 2: Physical Per-Tenant SQLite Databases (`Tenants` in `apps/lab-shop/tenant.ts`)

- Every `(labId, tenantId)` pair gets its own dedicated SQLite database:
  - **Serverless / Read-Only Mode (`:memory:`)**: Pure in-memory SQLite per tenant with LRU cap (`maxTenants`, default `256`) and idle TTL eviction (`ttlMs`, default `30 min`).
  - **Disk Mode**: Stored at `<dataDir>/<sha256(tenantId).slice(0, 24)>.db` — hashed filename prevents any filesystem path manipulation.
- **Storage Quota Guard**: Every opened tenant SQLite handle enforces `PRAGMA max_page_count` derived from `maxTenantBytes` (default `16 MiB`, configurable via `LAB_MAX_TENANT_BYTES`) so no single learner can cause unbounded memory or disk bloat.

### Layer 3: Request-Scoped `AsyncLocalStorage` Context (`TEN-008`, `TEN-009`)

- `needTenant` middleware wraps every authenticated request in `runWithTenantContext({ tenantId: s.tenant, labId: spec.id, db, actorId: s.actor }, () => next())`.
- `requireTenantContext()` and `TenantRepo.fromContext()` **fail loudly** (`TENANT_CONTEXT_MISSING`, HTTP 500) if invoked outside an authenticated tenant context — refusing to run unscoped queries.
- Background jobs use `tenants.runTenantTask(tenantId, fn, labId)` (`TEN-021`) so async work always carries the exact owning tenant context.

### Layer 4: Mandatory `tenant_id` Columns, Indexes & `TenantRepo` (`TEN-002` – `TEN-006`)

- Every core table (`users`, `orders`, `order_items`, `order_status_history`, `products`, `reviews`, `coupons`, `coupon_redemptions`, `cart_items`, `files`, `posts`, `emails`, `sandbox_responses`, `sandbox_logs`, `webhook_events`) carries a `tenant_id` column and a leading composite index `idx_<table>_tenant(tenant_id, ...)`.
- `TenantRepo` (`apps/lab-shop/tenant-repo.ts`) binds `WHERE tenant_id = ?` on every read/write/delete query, guaranteeing isolation even in an adversarial shared-DB scenario (`TEN-049`).
- **Static Lint Enforcement (`TEN-006`)**: `eslint.config.js` forbids direct imports of `better-sqlite3` anywhere inside `apps/lab-shop/**/*.ts` except `apps/lab-shop/tenant.ts` and `*.test.ts`.

---

## 3. Shared-State Audit Checklist (`TEN-022`)

| Component                                     | Isolation Strategy                                                                      | Verified By                                       |
| --------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Products & Categories (`TEN-010`)             | Per-tenant SQLite DB + `products.tenant_id` filter                                      | `tenant-isolation.test.ts`                        |
| Inventory / Stock (`TEN-011`)                 | Decremented atomically in tenant's own DB                                               | `tenant-isolation.test.ts` (`TEN-043`)            |
| Shopping Cart (`TEN-012`)                     | `cart_items.tenant_id` + per-tenant DB                                                  | `tenant-isolation.test.ts`                        |
| Orders & Order Numbers (`TEN-013`, `TEN-014`) | Sequential `order_number` starts at `1` per tenant                                      | `tenant-isolation.test.ts`                        |
| Coupons & Single-Use Redemptions (`TEN-015`)  | `coupons` + `coupon_redemptions` per tenant                                             | `tenant-isolation.test.ts` (`TEN-044`)            |
| Reviews & Ratings (`TEN-016`)                 | `reviews.tenant_id` + per-tenant DB                                                     | `tenant-isolation.test.ts`                        |
| Uploaded Files (`TEN-017`)                    | Stored outside webroot in tenant DB with random UUID key; cross-tenant ID returns `404` | `tenant-isolation.test.ts` (`TEN-042`)            |
| Sessions & CSRF Tokens (`TEN-018`)            | HMAC-signed with `labSecret`, bound to `(lab, tenant)`                                  | `tenant-isolation.test.ts` (`TEN-046`)            |
| In-Memory Cache (`TEN-019`)                   | `TenantScopedCache` namespaces keys as `${tenantId}\0${key}`; cleared on reset          | `tenant-isolation.test.ts` (`TEN-045`)            |
| Rate Limiter (`TEN-020`)                      | `TenantRateLimiter` namespaces buckets as `${tenantId}\0${bucket}`                      | `tenant-isolation.test.ts`                        |
| Companion Tools (Email, Sandbox, Webhook)     | Per-tenant tables + HMAC webhook token index (`webhookTokenFor`)                        | `tenant-isolation.test.ts`, `tools.test.ts`       |
| Background Tasks (`TEN-021`)                  | `tenants.runTenantTask()` wraps execution in `runWithTenantContext()`                   | `tenant-isolation.test.ts`                        |
| Victim Record IDs (`TEN-028`)                 | `deriveVictimRecordId(labSecret, tenantId)` in `core/crypto.ts`                         | `tenant-isolation.test.ts`, `flag-system.test.ts` |

---

## 4. Tenant Lifecycle, Provisioning & Cleanup (`TEN-023` – `TEN-036`)

- **Internal API Protection (`TEN-024`)**: `/api/internal/tenants/*` requires header `x-internal-key` checked via constant-time `safeEqual()`; missing or mismatched keys receive `401`.
  - `POST /api/internal/tenants/provision` — validates `tenantId`, creates & seeds DB, returns `{ ok, labId, tenant, created, webhookToken }`.
  - `POST /api/internal/tenants/cleanup` — runs `tenants.cleanupExpiredTenants()` and returns eviction count + stats.
  - `GET /api/internal/tenants/stats` — reports `{ activeMemory, totalTenants, maxTenants, ttlMs, maxTenantBytes, isMemory }`.
- **Clean Reset (`TEN-032` – `TEN-034`)**: `POST /api/reset` closes and destroys ONLY the calling tenant's DB, clears its `TenantScopedCache` & `TenantRateLimiter` entries, and re-seeds cleanly in milliseconds. Portal progress (hints unlocked, wrong submits) lives in Firestore/PortalStore and is never erased by a lab reset.
- **Idle Eviction (`TEN-035`)**: `cleanupExpiredTenants(now, { evictDisk })` closes idle handles beyond `ttlMs` (and optionally removes stale on-disk `.db` files) while invoking `onCleanupLog` for capacity observability.

---

## 5. Automated CI Verification (`TEN-047` – `TEN-049`)

- `apps/lab-shop/tenant-isolation.test.ts` runs automatically inside `npm test` and `.github/workflows/verify.yml`.
- **Zero-Config Class A Harness (`TEN-047`)**: Dynamically discovers all `class: A` labs via `listLabIds()` and verifies cross-tenant session isolation, solved-state isolation, and cross-tenant flag rejection for every lab automatically.
- **Adversarial Filter Regression Check (`TEN-049`)**: Verifies that `TenantRepo` isolates two tenants even when pointed at a shared SQLite handle, and proves that deliberately removing the `tenant_id` filter exposes cross-tenant rows so any future regression fails CI loudly.
