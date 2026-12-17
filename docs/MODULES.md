# Toggleable Business Modules Architecture (`MOD`)

Try2AT lab storefronts support **opt-in commercial business modules** declared in `lab.yaml` (`modules: [...]`). Modules enrich a lab with realistic enterprise workflows (multi-level approvals, wallets, multi-vendor marketplaces, B2B dealer credit lines, vouchers, verified reviews, support tickets, loyalty tiers, merchant webhooks, and alerts) while maintaining **zero attack-surface bleed when disabled** and **strict per-tenant isolation**.

---

## 1. Toggle Mechanism & Invariants (`MOD-001`..`MOD-008`)

1. **Declaration (`MOD-002`):** Labs list enabled modules in `lab.yaml` (`modules: [wallet, loyalty]`), validated against `AVAILABLE_MODULES` in `core/spec.ts`.
2. **Startup Loader & Dependencies (`MOD-003`, `MOD-008`):** `loadModules()` in `apps/lab-shop/modules/index.ts` deduplicates module IDs, rejects unknown names, and enforces declared dependencies at boot time (for example, `vendors` requires `shop`, and `loyalty` requires `wallet`).
3. **Disabled = HTTP `404` (`MOD-004`):** Disabled modules never call `registerRoutes()`. Requesting any disabled module route returns a clean `404` — hiding UI links alone is never sufficient.
4. **Disabled = Excluded from GraphQL SDL (`MOD-005`):** `buildGraphqlSchema(enabledModules)` and `validateGraphqlQuery()` expose only core fields plus fields registered by active modules. Querying fields from disabled modules fails schema validation.
5. **Disabled = Zero Migration / Seed Footprint (`MOD-006`):** Only active modules execute `mod.migrate(db)`; disabled module tables are never created or seeded.
6. **Automatic Navigation Sync (`MOD-007`):** `getModuleNavItems()` and `renderLabNav()` render navigation items exclusively for enabled modules, preventing dead links.

---

## 2. Module Security Surface Guide for Lab Authors (`MOD-053`)

Every module ships **secure by default** (parameterized SQL, server-side RBAC, atomic transactions, strict tenant scoping). When authoring a lab, selectively introduce a single tagged vulnerability (`// VULN(<lab-id>): ...`) on a realistic business flow.

### 2.1 Approval Workflow (`approvals` — `MOD-009`..`MOD-018`)

- **Tables:** `approval_configs`, `approval_requests`, `approval_steps`, `approval_delegations` (all with `tenant_id`).
- **Key Routes:** `GET /api/approvals/queue`, `GET /api/approvals/pending-count`, `POST /api/approvals`, `POST /api/approvals/:id/decide`, `POST /api/approvals/delegations`, `GET /api/approvals/:id/history`, `PUT /api/admin/approvals/config`.
- **Natural Vulnerability Surfaces:** Approval tier skip (approving level 2 before level 1), expired delegation replay, unauthorized self-approval, or IDOR on `/api/approvals/:id/history`.

### 2.2 Wallet & Ledger (`wallet` — `MOD-019`..`MOD-029`)

- **Tables:** `wallets`, `wallet_transactions` (all with `tenant_id`).
- **Key Routes:** `GET /api/wallet`, `GET /api/wallet/transactions`, `GET /api/wallet/reconcile`, `POST /api/wallet/topup`, `POST /api/wallet/pay`, `POST /api/wallet/transfer`, `POST /api/wallet/refund`.
- **Natural Vulnerability Surfaces:** Race condition on concurrent transfers/payments, negative transfer amounts, double refund on cancelled orders, or missing admin check on `/api/wallet/refund`.

### 2.3 Multi-Vendor Marketplace (`vendors` — `MOD-030`..`MOD-038`, depends on `shop`)

- **Tables:** `vendors`, `vendor_applications`, `vendor_products`, `vendor_sub_orders` (all with `tenant_id`).
- **Key Routes:** `GET /api/vendors/me`, `POST /api/vendors/apply`, `POST /api/admin/vendors/applications/:id/review`, `PATCH /api/vendors/products/:productId`, `GET /api/vendors/:vendorId/revenue`.
- **Natural Vulnerability Surfaces:** Horizontal privilege escalation editing another vendor's SKU price, vertical privilege escalation self-approving vendor registration, or cross-vendor revenue disclosure.

### 2.4 B2B Dealers & Credit Quota (`dealers` — `MOD-039`..`MOD-046`)

- **Tables:** `dealers`, `dealer_quota_history`, `dealer_prices`, `dealer_invoices` (all with `tenant_id`).
- **Key Routes:** `POST /api/admin/dealers/:userId/quota`, `GET /api/dealers/me/prices`, `POST /api/dealers/orders`, `POST /api/dealers/invoices/:id/pay`, `GET /api/dealers/me/receivables`.
- **Natural Vulnerability Surfaces:** Negotiated price-list IDOR (`?dealerId=`), credit-limit bypass on bulk orders, or quota double-release on duplicate invoice settlement.

### 2.5 Commercial Extension Modules

- **`shop`:** Full storefront catalog, cart, checkout, order status state machine, admin product CRUD, and coupon primitives.
- **`coupons`:** Promo/voucher engine (`promo_vouchers`, `promo_redemptions`) — great for coupon stacking & single-use race labs.
- **`reviews`:** Verified buyer reviews & moderation (`verified_reviews`) — ideal for Stored XSS & moderation bypass labs.
- **`tickets`:** Customer support tickets & attachments (`support_tickets`, `ticket_attachments`) — ideal for file upload & BOLA labs.
- **`loyalty` (depends on `wallet`):** Points earning, tiers (`Bronze`..`Master`), and wallet redemption (`loyalty_accounts`, `loyalty_ledger`) — ideal for integer overflow / rounding arbitrage labs.
- **`webhooks`:** Merchant order webhook subscriptions & delivery logs (`merchant_webhooks`, `merchant_webhook_deliveries`) — ideal for SSRF labs.
- **`notifications`:** In-app alert center (`in_app_notifications`) — ideal for cross-user notification disclosure labs.

---

## 3. Shared-State & Per-Tenant Isolation Audit (`MOD-050`..`MOD-052`)

Every Class A lab opens an isolated SQLite database per `(lab, tenant)`. In addition, every table created by every registered module carries a `tenant_id TEXT NOT NULL DEFAULT ''` column and zero module-level global mutable singletons exist in memory:

| Module          | Tables Audited (`tenant_id` verified by `modules.test.ts`)                                                                        | Shared Process State |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `shop`          | `categories`, `products`, `cart_items`, `order_items`, `order_status_history`, `product_reviews`, `coupons`, `coupon_redemptions` | None                 |
| `wallet`        | `wallets`, `wallet_transactions`                                                                                                  | None                 |
| `approvals`     | `approval_configs`, `approval_requests`, `approval_steps`, `approval_delegations`                                                 | None                 |
| `vendors`       | `vendors`, `vendor_applications`, `vendor_products`, `vendor_sub_orders`                                                          | None                 |
| `dealers`       | `dealers`, `dealer_quota_history`, `dealer_prices`, `dealer_invoices`                                                             | None                 |
| `coupons`       | `promo_vouchers`, `promo_redemptions`                                                                                             | None                 |
| `reviews`       | `verified_reviews`                                                                                                                | None                 |
| `tickets`       | `support_tickets`, `ticket_attachments`                                                                                           | None                 |
| `loyalty`       | `loyalty_accounts`, `loyalty_ledger`                                                                                              | None                 |
| `webhooks`      | `merchant_webhooks`, `merchant_webhook_deliveries`                                                                                | None                 |
| `notifications` | `in_app_notifications`                                                                                                            | None                 |

---

## 4. Chapter 1 Module Assignment Plan (`MOD-055`)

| Lab ID                   | Theme         | Default `lab.yaml` Modules      | Rationale                                                        |
| ------------------------ | ------------- | ------------------------------- | ---------------------------------------------------------------- |
| `ch01-orders-idor`       | `minimart`    | `[]` (core storefront orders)   | Focused single-surface receipt IDOR without extra API noise      |
| `ch01-admin-access`      | `volttech`    | `[]` (core admin console)       | Clean administrative endpoint discovery                          |
| `ch01-checkout-workflow` | `fashion`     | `[]` (core multi-step checkout) | Pure state-machine validation without wallet/voucher distraction |
| `ch01-info-errors`       | `bookstore`   | `[]` (core diagnostics)         | Minimal surface for error & metadata disclosure                  |
| `ch05-api-docs`          | `marketplace` | `[]` (core OpenAPI discovery)   | Documented vs undocumented API enumeration                       |

_(Advanced chapters enable targeted combinations such as `['wallet', 'loyalty']`, `['shop', 'vendors']`, `['approvals']`, or `['dealers', 'webhooks']` directly in each lab's `lab.yaml`.)_

---

## 5. Checklist: Adding a New Business Module (`MOD-054`)

1. Create `apps/lab-shop/modules/<name>.ts` exporting a `LabModule` object with `name`, `dependencies`, `tables`, `graphqlFields`, `navItem`, `migrate(db)`, and `registerRoutes(app, deps)`.
2. Include `tenant_id TEXT NOT NULL DEFAULT ''` on **every** SQL table and add tenant-prefixed indexes.
3. Wrap multi-statement financial or state transitions in `db.transaction(...)`.
4. Enforce server-side RBAC on every privileged action (`admin`, `staff`, `approver`, `merchant`).
5. Register the module in `apps/lab-shop/modules/index.ts` (`MODULE_REGISTRY`) and `core/spec.ts` (`AVAILABLE_MODULES`).
6. Add unit, combination, disabled-`404`, RBAC, and cross-tenant isolation tests in `apps/lab-shop/modules/modules.test.ts`.
7. Run `npm.cmd run typecheck` and `npm.cmd test` — verify zero regressions and startup time `< 250ms`.
