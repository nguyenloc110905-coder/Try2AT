# Shop Template Specification (`SPL-004`, `SPL-006`..`SPL-016`, `SPL-023`)

> **Runtime:** `apps/lab-shop/lab-router.ts`, `apps/lab-shop/tenant.ts`, `apps/lab-shop/modules/`

The `shop` template is the primary e-commerce storefront used for Class A web security labs. It supports multiple visual themes without code changes (`minimart`, `volttech`, `fashion`, `bookstore`, `marketplace`) and toggleable domain modules declared in `lab.yaml#modules`.

---

## 1. Roles & Permissions Matrix (`SPL-004`)

| Action / Resource                      |    Anonymous (no tenant)    | Tenant Guest (no actor) |       Customer (`customer`)       | Staff / Approver (`staff`) |    Admin (`admin`)     |
| -------------------------------------- | :-------------------------: | :---------------------: | :-------------------------------: | :------------------------: | :--------------------: |
| `GET /` storefront catalog             | Public landing (no DB rows) | Read released products  |      Read released products       |     Read all products      | Read & manage products |
| `POST /api/login` / `/api/logout`      |    `401` (needs tenant)     |         Allowed         |              Allowed              |          Allowed           |        Allowed         |
| `GET /account` & `GET /api/me`         |            `401`            |   Login form / `401`    |       Own profile & balance       |        Own profile         |      Own profile       |
| `GET /api/orders` & `/api/orders/:id`  |            `401`            |          `401`          | Own orders only (unless IDOR lab) | Department / store orders  |   All tenant orders    |
| `POST /api/cart` & `/checkout*`        |            `401`            |          `401`          |        Own cart & checkout        |    Own cart & checkout     |  Own cart & checkout   |
| `POST /api/reviews`                    |            `401`            |          `401`          |        Post product review        |  Post & moderate reviews   |  Full review control   |
| `POST /api/coupons/redeem`             |            `401`            |          `401`          |     Redeem single-use coupon      |       Redeem coupon        | Issue & revoke coupons |
| `GET /admin*` / `/api/admin*`          |            `401`            |          `401`          | `403` (unless Access Control lab) |           `403`            |   Full admin console   |
| `POST /api/reset` / `/api/submit-flag` |            `401`            |         Allowed         |              Allowed              |          Allowed           |        Allowed         |

---

## 2. Per-Tenant SQLite Data Schema (`SPL-006`)

Every table lives inside the tenant's isolated SQLite database (`apps/lab-shop/tenant.ts`):

| Table        | Key Columns & Constraints                                                                                                                                                                           | Notes                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `users`      | `id PK`, `username UNIQUE`, `password`, `role`, `display`, `email`, `balance INT DEFAULT 1000`, `mfa_code`, `mfa_verified INT DEFAULT 1`, `api_key`                                                 | Seeded per tenant; non-demo passwords derived via `derive(secret, 'pw', tenant, username)`.    |
| `products`   | `id PK`, `category_id`, `slug UNIQUE`, `name`, `category`, `price INT CHECK(price >= 0)`, `released INT DEFAULT 1`, `description`, `sku`, `stock INT CHECK(stock >= 0)`, `image_url`, `secret_kind` | Supports unreleased items (`released = 0`) for SQLi/filter bypass labs.                        |
| `orders`     | `id PK`, `user_id FK->users.id`, `total INT`, `status`, `note_kind ('text'\|'flag')`, `note`                                                                                                        | Order IDs offset by per-tenant deterministic random base (`1000..9999`) to prevent ID copying. |
| `cart_items` | `id PK`, `user_id`, `product_id`, `qty INT CHECK(qty > 0)`, `unit_price`, `UNIQUE(user_id, product_id)`                                                                                             | Cart state isolated per tenant & actor.                                                        |
| `reviews`    | `id PK`, `product_id`, `author`, `body`, `created_at`                                                                                                                                               | Escaped by default via `escHtml()`; selective sink for XSS labs.                               |
| `coupons`    | `code PK`, `discount`, `discount_amount`, `redeemed`, `redeemed_by`, `single_use`, `used_count`, `created_at`                                                                                       | Tenant-local coupon state (race condition / business logic labs).                              |
| `files`      | `id PK`, `owner_id`, `filename UNIQUE`, `content_type`, `content`, `is_secret`                                                                                                                      | Simulated file storage for upload/traversal labs.                                              |
| `posts`      | `id PK`, `author_id`, `title`, `body`, `published`, `secret_kind`                                                                                                                                   | Shared content table extended by `blog` template.                                              |
| `lab_meta`   | `key PK`, `value`, `updated_at`                                                                                                                                                                     | Stores `solved = '1'` and solve timestamp per tenant.                                          |

---

## 3. Core Flows (`SPL-007`, `SPL-008`, `SPL-009`)

### Authentication & Session Flow (`SPL-007`)

1. Learner launches lab via Portal -> `GET /enter?token=<hmac>` -> receives signed session cookie `{ tenant: uid, exp }` (`actor` unset).
2. Learner signs in via `POST /api/login` (`{ username, password }`) or `/account` form -> verifies credentials against tenant `users` table -> re-signs cookie `{ tenant: uid, actor: user.id, exp }`.
3. Invalid credentials return `401` without altering `tenant` binding. `POST /api/logout` clears `actor` while preserving `tenant`.

### Purchase & Checkout Flow (`SPL-008`)

1. Browse catalog (`GET /`, `GET /product/:id`) -> select SKU & quantity (`qty > 0`).
2. Add to cart (`POST /api/cart`) -> server resolves authoritative `unit_price` from `products.price`.
3. Optional coupon application (`POST /api/coupons/redeem`) -> validates `single_use` & `redeemed = 0`.
4. Payment authorization (`POST /checkout/pay`) -> verifies `users.balance >= total` -> deducts credit & marks payment authorized.
5. Order confirmation (`POST /checkout/confirm`) -> requires completed authorization state, creates `orders` row, clears `cart_items`.

### Order State Machine (`SPL-009`)

`Draft` -> `Pending payment` -> `Paid` -> `Processing` -> `In transit` -> `Delivered` (terminal)

- Allowed cancellation transitions: `Draft | Pending payment | Paid` -> `Cancelled` (triggers atomic credit refund).
- Disallowed transitions (e.g., `Delivered -> Pending payment`, `Cancelled -> Paid`, or skipping `Paid -> Confirmed`) return `409 Conflict` unless explicitly weakened in a workflow-bypass lab (`ch01-checkout-workflow`).

---

## 4. REST API, GraphQL Surface & Screens (`SPL-010`, `SPL-011`, `SPL-012`)

### Core REST API (`SPL-010`)

| Endpoint              | Auth                     | Request / Response                                                 | Error Codes         |
| --------------------- | ------------------------ | ------------------------------------------------------------------ | ------------------- |
| `POST /api/login`     | `needTenant`             | `{ username, password }` -> `{ ok: true, user }`                   | `400`, `401`        |
| `POST /api/logout`    | `needTenant`             | `{}` -> `{ ok: true }`                                             | `401`               |
| `GET /api/products`   | `needTenant`             | Query `?category=&q=` -> `Product[]`                               | `401`               |
| `GET /api/orders`     | `needTenant + needActor` | `Order[]` owned by `s.actor`                                       | `401`               |
| `GET /api/orders/:id` | `needTenant + needActor` | Single `Order` (computes flag on demand if `note_kind === 'flag'`) | `401`, `403`, `404` |
| `POST /api/cart`      | `needTenant + needActor` | `{ productId, qty }` -> updated cart items                         | `400`, `401`, `404` |
| `POST /api/reset`     | `needTenant`             | `{}` -> `{ ok: true }`                                             | `401`               |

### GraphQL Surface Contract (`SPL-011`)

For GraphQL-enabled labs (`/api/graphql`), field visibility follows strict tenant & actor boundaries:

- Public (tenant-scoped): `products(category, search)`, `product(id) { id, name, price, category, description }`.
- Authenticated (`needActor`): `me { id, username, display, email, balance }`, `myOrders { id, total, status }`.
- Admin-only (`role === 'admin'`): `allUsers { id, username, role }`, `internalAuditNote` (Flag reveal sink in broken GraphQL authorization labs).

### Storefront Screens (`SPL-012`)

- `/` — Hero banner, category filter pills, search input, responsive product grid with themed SVG artwork.
- `/product/:id` — Product detail, SKU, stock badge, add-to-cart form, customer reviews list.
- `/account` — Sign-in form (unauthenticated) or customer dashboard (balance, recent orders, profile metadata).
- `/orders/:id` — Detailed receipt view & order note.
- `/checkout` — Multi-step shopping bag, store credit verification, and confirmation receipt.

---

## 5. Toggleable Business Modules (`SPL-013`..`SPL-016`)

Modules are registered via `apps/lab-shop/modules/registry.ts` and activated per lab in `lab.yaml#modules`:

1. **Multi-level Order Approval (`SPL-013`):** Orders above threshold require `Requested -> ManagerApproved -> FinanceApproved -> Fulfilled`. Exposes `POST /api/approvals/:orderId/approve` & `/reject`; enforces distinct approver roles (`requester !== approver`).
2. **Internal Wallet (`wallet`, `SPL-014`):** Implemented in `apps/lab-shop/modules/wallet.ts`. Maintains double-entry ledger (`wallet_ledger`) with non-negative balance invariant (`balance >= 0`) and atomic SQLite transactions for `POST /api/wallet/transfer` and `POST /api/wallet/topup`.
3. **Multi-Vendor Marketplace (`shop`, `SPL-015`):** Implemented in `apps/lab-shop/modules/shop.ts`. Scopes catalog listings, inventory, and payouts by `vendor_id` (`vendor` role can edit only own listings; cross-vendor mutations return `403`).
4. **Dealer & Credit Limit (`SPL-016`):** B2B partner accounts hold `credit_limit` and `credit_used` (`credit_used <= credit_limit` invariant). Exposes `POST /api/dealer/quotes` and `POST /api/dealer/drawdown`.

---

## 6. Approved Vulnerability Injection Points (`SPL-023`)

| Injection Point                         | Target Vuln Classes                  | Mechanism Disabled                              | Blast Radius                        |
| --------------------------------------- | ------------------------------------ | ----------------------------------------------- | ----------------------------------- |
| `GET /api/orders/:id`                   | IDOR / BOLA                          | Omit `AND user_id = s.actor` check              | Single tenant DB only               |
| `GET /admin-console`, `/api/admin*`     | Broken Access Control                | Omit `actor.role === 'admin'` check             | Single tenant DB only               |
| `POST /checkout/confirm`                | Business Logic / Workflow Skip       | Omit payment step verification                  | Single tenant DB only               |
| `GET /?category=` / `/api/products`     | SQL Injection                        | Interpolate parameter in read-only SELECT       | Single tenant SQLite file only      |
| `POST /api/reviews`                     | Stored / Reflected XSS               | Omit `escHtml()` on review body                 | Learner's own browser & tenant      |
| `POST /api/coupons/redeem`              | Race Condition / TOCTOU              | Split check-then-update outside transaction     | Single tenant coupon table only     |
| `GET /diagnostics`, `/api/openapi.json` | Information Disclosure / API Testing | Expose debug telemetry or undocumented endpoint | Single tenant flag computation only |
