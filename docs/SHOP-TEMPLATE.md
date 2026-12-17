# Commercial Shop Template Architecture & Lab Surface (`SHP-001` – `SHP-060`)

This document describes the hardened default `lab-shop` application used as the foundation for Try2AT Class A labs. In its baseline state, **every defense is enabled by default** (`SHP-017`, `SHP-059`); individual labs mount custom routes in `labs/<id>/routes.ts` to disable **strictly one intended security control**.

---

## 1. Architecture Decisions (`SHP-002`, `SHP-003`)

### Server-Side Rendering & Template Layer (`SHP-002`)

- **Decision**: Server-rendered HTML via TypeScript template modules (`apps/lab-shop/ui.ts`, `shop-routes.ts`, `templates/blog.ts`, `templates/hr.ts`) with explicit context-aware HTML escaping (`escHtml()`).
- **Rationale**: Zero external template runtime overhead in serverless/container execution, deterministic theming via JSON design tokens (`apps/lab-shop/themes/*.json`), strict XSS-safe default output (`SHP-037`), and clean extension points for Chapter 3 SSTI/template-injection labs (which can opt into a dedicated server-side template engine only in the specific lab route).

### Embedded Lab Database (`SHP-003`, `SHP-004`)

- **Decision**: `better-sqlite3` managed exclusively by `apps/lab-shop/tenant.ts` (`Tenants`) and queried through `apps/lab-shop/tenant-repo.ts` (`TenantRepo`).
- **Rationale**: Sub-millisecond cold start and reset (`TEN-031`, `TEN-032`), full raw SQL support for Chapter 2 SQLi labs when intentionally unparameterized in a lab route, zero-write `:memory:` mode for serverless/read-only containers (`SHP-058`), and deterministic connection teardown (`closeAll()`).

---

## 2. Core Data Schema (`SHP-009` – `SHP-012`)

Every table includes `tenant_id` with a leading index (`TEN-002`, `TEN-003`):

- **Users & Roles (`SHP-009`)**: `users(id, tenant_id, username, password, role, display, email, balance, mfa_code, mfa_verified, api_key, locked)` — new registrations hash passwords with `scryptSync` + 16-byte random salt (`scrypt$<salt>$<hash>`).
- **Products & Categories (`SHP-010`)**: `products(id, tenant_id, category_id, slug, name, category, price, released, description, sku, stock, image_url, secret_kind, created_at)` + `categories(id, slug, name)`.
- **Cart & Orders (`SHP-011`)**: `cart_items(id, tenant_id, user_id, product_id, qty, unit_price)`, `orders(id, tenant_id, order_number, user_id, total, status, note_kind, note, shipping_address, payment_method, coupon_code, discount_applied, created_at)`, `order_items(...)`, `order_status_history(...)`, `coupons(...)`, `coupon_redemptions(...)`.
- **Reviews & Uploads (`SHP-012`, `SHP-038` – `SHP-042`)**: `reviews(id, tenant_id, product_id, user_id, author, rating, body, image_file_id, created_at)` and `files(id, tenant_id, owner_id, storage_key, filename, content_type, content, size_bytes, is_private, is_secret, created_at)`.

---

## 3. Four-Role RBAC Matrix (`SHP-016`, `SHP-017`)

Defined in `ROLE_PERMISSIONS` (`apps/lab-shop/tenant-repo.ts`):

| Role       | Aliases                       | Allowed Capabilities                                                                                                                         |
| ---------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `guest`    | _(unauthenticated)_           | `catalog:read`                                                                                                                               |
| `buyer`    | `student`, `customer`, `user` | `catalog:read`, `cart:write`, `orders:read_own`, `orders:create`, `orders:cancel_own`, `reviews:write`, `profile:write_own`, `uploads:write` |
| `merchant` | `vendor`, `staff`             | All `buyer` permissions + `products:manage`, `coupons:manage`, `reports:revenue`                                                             |
| `admin`    | `admin`                       | All `merchant` permissions + `orders:manage_all`, `users:manage`, `admin:panel`                                                              |

---

## 4. Order Status State Machine (`SHP-033`, `SHP-034`)

```text
  [pending] ──▶ [paid] ──▶ [shipping] ──▶ [delivered]
      │           │
      └──▶ [cancelled] ◀──┘   (restores product stock atomically)
```

Invalid transitions (e.g., `pending -> delivered` or `delivered -> cancelled`) throw `RepoError(400)`.

---

## 5. Storefront, REST, GraphQL & Admin Surface Map (`SHP-060`)

Lab authors can override any route by registering it in `labs/<id>/routes.ts` (mounted **before** default shop routes).

### Browser SSR Routes

| Method & Path                                                 | Auth / Role     | Purpose & Lab Hook Opportunities                                                                                                                                                                                 |
| ------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /healthz`                                                | Public          | Minimal `200 ok` health check (`SHP-008`)                                                                                                                                                                        |
| `GET /enter?token=...`                                        | Launch token    | Verifies signed launch token and issues tenant-bound session cookie                                                                                                                                              |
| `GET /`                                                       | Optional tenant | Storefront catalog with search (`q`), category pills, price range (`minPrice`/`maxPrice`), sort (`newest`, `price_asc`, `price_desc`, `rating`), pagination (`page`, `pageSize`) — **SQLi / Reflected XSS hook** |
| `GET /product/:id`                                            | Tenant          | Product details, specs, stock, star rating summary, HTML-escaped reviews — **Stored XSS / SQLi hook**                                                                                                            |
| `POST /product/:id/reviews`                                   | Tenant          | Post product review (`rating` 1..5, `body`)                                                                                                                                                                      |
| `POST /product/:id/reviews/:rid/edit\|delete`                 | Actor (owner)   | Edit/delete own review — **IDOR / CSRF hook**                                                                                                                                                                    |
| `GET /cart`, `POST /cart/add\|update\|remove`                 | Actor           | Persistent shopping cart with stock validation (`SHP-023` – `SHP-025`)                                                                                                                                           |
| `GET /checkout`, `POST /checkout/step\|complete`              | Actor           | 3-step checkout (Shipping → Payment & Coupon → Confirm) — **Workflow bypass / Business logic / Race condition hook**                                                                                             |
| `GET /orders`, `GET /orders/:id`, `POST /orders/:id/cancel`   | Actor (owner)   | Order history, detailed receipt with status timeline, cancel restoring stock — **IDOR hook**                                                                                                                     |
| `GET/POST /register`, `GET /account`, `POST /login\|logout`   | Tenant          | Auth flows (scrypt password hashing, `HttpOnly; SameSite=Lax` cookies) — **Auth / Brute-force / Session hook**                                                                                                   |
| `POST /account/profile`, `POST /account/password`             | Actor + CSRF    | Profile update & password change protected by `ctx.requireCsrf` — **CSRF / Mass assignment hook**                                                                                                                |
| `GET /admin`, `POST /admin/coupons`, `GET /admin/revenue.csv` | `admin`         | Store admin console & CSV revenue export — **Privilege escalation / Broken access control hook**                                                                                                                 |

### JSON REST, Upload & GraphQL APIs

| Method & Path                                                                | Auth / Role    | Purpose                                                                                                                                           |
| ---------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/products`, `GET /api/products/:id`                                 | Tenant         | Paginated, filterable, sortable product catalog API (`SHP-049`)                                                                                   |
| `GET/POST/PATCH/DELETE /api/cart*`                                           | Actor          | Full cart REST API (`SHP-050`)                                                                                                                    |
| `GET/POST /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel` | Actor          | Orders REST API with strict ownership checks (`SHP-051`)                                                                                          |
| `GET/PATCH /api/profile`                                                     | Actor          | Strict allowlist (`display`, `email` ONLY — rejects `role`, `balance`, etc. per `SHP-052`)                                                        |
| `POST /api/coupons/preview`                                                  | Actor          | Coupon calculation & single-use validation                                                                                                        |
| `POST /api/uploads`, `GET /uploads/:id`                                      | Actor / Tenant | Magic-byte validated PNG/JPEG/GIF/WebP uploads (max 512 KiB), stored outside webroot, private ownership enforcement (`SHP-038` – `SHP-042`)       |
| `POST /api/graphql`                                                          | Tenant         | GraphQL (`products`, `product`, `me`, `orders`, `order`, `users`), resolver-level RBAC (`SHP-054`), introspection disabled by default (`SHP-055`) |
| `POST /api/reset`                                                            | Tenant         | Resets current learner's tenant DB only                                                                                                           |
| `GET /api/status`, `POST /api/submit-flag`                                   | Tenant         | Live solved state & flag verification                                                                                                             |

### Observability & Container Hardening (`SHP-056` – `SHP-058`)

- **Structured Request Logs (`SHP-056`)**: Emits `{ ts, labId, tenant, actor, method, path, status, durationMs }` with automatic flag/secret redaction.
- **Activity Ping Hook**: Throttled fire-and-forget `POST /api/internal/activity-ping` (30s window) notifying the portal when `PORTAL_INTERNAL_URL` and `LAB_INTERNAL_PING_KEY` are configured.
- **Container Packaging (`SHP-057`, `SHP-058`)**: `apps/lab-shop/Dockerfile` builds a slim Node 24 runtime running as non-root `USER node` with `LAB_STORAGE=memory` (or tmpfs `/tmp/lab-data`), compatible with `--read-only` root filesystem.

---

## 6. Baseline Security Audit Summary (`SHP-059`)

| Vulnerability Class                   | Default Protection in `lab-shop`                                                                                    | Status   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------- |
| SQL Injection                         | 100% parameterized `better-sqlite3` prepared statements in `TenantRepo`                                             | Hardened |
| Cross-Site Scripting (XSS)            | `escHtml()` on all rendered user/product/review/order strings                                                       | Hardened |
| IDOR / Broken Object Access           | `user_id = s.actor` + `tenant_id = this.tenantId` on orders, reviews, uploads                                       | Hardened |
| Broken Function Level Auth            | `requireRole('admin')` + `ROLE_PERMISSIONS` on all `/admin` & `/api/admin/*`                                        | Hardened |
| Mass Assignment                       | `PATCH /api/profile` rejects any key outside `{ display, email }`                                                   | Hardened |
| CSRF                                  | `SameSite=Lax` cookies + `ctx.csrfTokenFor` / `ctx.requireCsrf` (constant-time `safeEqual`)                         | Hardened |
| Unrestricted File Upload              | Magic-byte inspection (PNG/JPEG/GIF/WebP), 512 KiB cap, non-webroot UUID storage, `X-Content-Type-Options: nosniff` | Hardened |
| GraphQL Introspection & Over-Exposure | `__schema`/`__type` blocked by default; `users` requires `admin`; `me`/`orders` require auth                        | Hardened |
| Information Disclosure / Stack Traces | Centralized 404/500 handler redacting flags & secrets; `x-powered-by` disabled; minimal `/healthz`                  | Hardened |
| Cross-Tenant Data Leakage             | Per-tenant SQLite DB + `tenant_id` filters + `AsyncLocalStorage` + `(lab, tenant)` HMAC cookies                     | Hardened |
