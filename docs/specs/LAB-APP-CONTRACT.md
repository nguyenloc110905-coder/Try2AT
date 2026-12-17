# Lab Application Contract (`SPL-001`..`SPL-003`, `SPL-025`..`SPL-030`)

> **Runtime Implementation:** `apps/lab-shop/lab-router.ts`, `apps/lab-shop/server.ts`, `apps/lab-shop/tenant.ts`, `apps/lab-shop/ui.ts`

This specification defines the uniform HTTP interface, authentication handoff, API conventions, Academy Chrome, companion web-testing tools, storage lifecycle, and telemetry hooks shared by every Try2AT lab application.

---

## 1. Path & API Naming Conventions (`SPL-002`, `SPL-003`)

- **Mounting modes:**
  - Single-lab standalone mode: `basePath = ""` (routes mounted at `/`, `/enter`, `/api/...`).
  - Multi-lab hub / serverless mode (`MULTI_LAB=1`): `basePath = "/lab/<labId>"` with cookie scoped to `Path=/lab/<labId>` and cookie name `sess_<labId_sanitized>`.
- **URL conventions:**
  - SSR pages use lowercase kebab-case nouns: `/`, `/account`, `/product/:id`, `/orders/:id`, `/checkout`, `/post/:slug`, `/directory`, `/documents`, `/leave`.
  - JSON REST APIs live under `/api/*` using plural resource nouns (`/api/products`, `/api/orders`, `/api/cart`, `/api/status`, `/api/reset`, `/api/submit-flag`).
  - Companion educational tools live under `/tools/*` (`/tools/email`, `/tools/sandbox`, `/tools/webhook`).
- **Response & error conventions:**
  - JSON responses set `Content-Type: application/json`; errors return `{ "error": "<human-readable message>" }` with standard HTTP codes (`400` validation, `401` missing/invalid session or actor, `403` forbidden, `404` not found, `409` conflict, `500` redacted generic error).
  - Pagination parameters (where applicable): `?limit=<1..100>&offset=<>=0>`, returning `{ items, total, limit, offset }`.
  - `X-Powered-By` is explicitly disabled on every Express app.

---

## 2. Core Platform HTTP Endpoints

| Method & Path               | Auth Required                | Purpose & Response Contract                                                                                                                                                                                                                                                       |
| --------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /healthz`              | None                         | Liveness probe. Returns `200 ok` (single-lab) or `200 { ok: true, labs: N }` (multi-lab hub).                                                                                                                                                                                     |
| `GET /enter?token=<signed>` | Signed HMAC launch token     | Verifies `verify<{ uid, lab }>(LAB_SECRET, token)` and asserts `t.lab === spec.id`. Rejects missing/forged/expired tokens with `401`. On success, sets `HttpOnly; SameSite=Lax` signed session cookie `{ tenant: t.uid, exp }` (TTL 3600s) and redirects `302` to `${basePath}/`. |
| `GET /theme.css`            | None                         | Serves CSS custom properties generated from `apps/lab-shop/themes/<theme>.json`.                                                                                                                                                                                                  |
| `GET /api/status`           | Tenant cookie (`needTenant`) | Returns `{ labId, solved, solvedAt, sessionExp, unreadEmails, webhookCount, oobCount }`.                                                                                                                                                                                          |
| `POST /api/submit-flag`     | Tenant cookie (`needTenant`) | Accepts `{ flag: string }`, validates via `verifyFlagWithLabSecret(secret, s.tenant, flag)`. Returns `200 { correct: true, solved: true, solvedAt }` or `400 { correct: false, solved, message }`.                                                                                |
| `POST /api/reset`           | Tenant cookie (`needTenant`) | Resets ONLY the calling tenant's SQLite database (`tenants.reset(s.tenant)`), re-seeds cleanly, clears actor login while preserving tenant binding, returns `200 { ok: true }`.                                                                                                   |

---

## 3. Academy Chrome & Companion Testing Tools

Every SSR lab page renders inside the shared **Academy Chrome** (`apps/lab-shop/ui.ts`):

- Top Academy banner showing lab status pill (`Not solved` / `Solved`), difficulty badge, session expiry countdown, **Submit Flag** modal, **Reset Lab** button, **Lab Brief** drawer, and return link to `${portalOrigin}/labs/${labId}`.
- Live badge counters for companion tools (all strictly tenant-scoped inside the tenant SQLite DB):

| Companion Tool              | Route Prefix                         | SQLite Tables                       | Purpose                                                                                                                                                                                     |
| --------------------------- | ------------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Email Client (Webmail)**  | `/tools/email`, `/api/tools/email*`  | `emails`                            | Captures simulated verification links, password reset emails, and phishing/CSRF triggers per tenant.                                                                                        |
| **Response Sandbox**        | `/tools/sandbox`, `/sandbox/*`       | `sandbox_responses`, `sandbox_logs` | Lets learners host custom HTTP responses (status, `Content-Type`, HTML/JS body) and inspect access logs.                                                                                    |
| **Webhook / OOB Inspector** | `/tools/webhook`, `/webhook/:token*` | `webhook_events`                    | Generates an unforgeable per-tenant 16-hex callback token (`HMAC-SHA256(secret, "webhook:" + tenant)`) to capture SSRF, blind XSS, and OOB HTTP callbacks without external internet access. |

---

## 4. Storage Lifecycle: On-Disk SQLite vs VPS-Less `:memory:` (`apps/lab-shop/tenant.ts`)

`Tenants` implements a hard per-tenant database boundary supporting two deployment profiles:

1. **On-disk mode (default for local dev, verifier, persistent instances):**
   - Stores one SQLite file per tenant at `<DATA_DIR>/<sha256(tenant).slice(0,24)>.db`.
   - Persists `_webhook_index.json` mapping deterministic webhook tokens back to owning tenants.
   - `reset(tenant)` closes the handle, deletes `.db` / `-wal` / `-shm`, and immediately re-creates + re-seeds.
2. **VPS-less serverless `:memory:` mode (`DATA_DIR=":memory:"` or `LAB_STORAGE="memory"`):**
   - Zero filesystem writes (`new Database(':memory:')`), safe for Cloud Run / Firebase App Hosting / Vercel serverless instances (`apps/lab-shop/serverless.ts`).
   - Bounded by LRU eviction (`LAB_MAX_TENANTS`, default `256`) and idle TTL eviction (`LAB_TENANT_TTL_MS`, default `30` minutes).

---

## 5. On-Demand Flag Computation & Portal Telemetry (`SPL-025`..`SPL-027`)

- **On-demand flag derivation (`SPL-027`):** Labs MUST NEVER store flags in SQLite rows, seed scripts, or static files. Seed data stores a marker (`note_kind = 'flag'` or `secret_kind = 'flag'`), and the vulnerable route computes `flagFor(ctx.secret, s.tenant)` strictly at response time when the exploit condition is satisfied.
- **Activity signals (`SPL-025`):** Lab-to-portal activity pings (`POST /api/internal/activity`) are optional, signed with the internal lab service token, throttled server-side to at most 1 accepted ping per 30s per `(uid, labId)`, and drive hint unlock timers (`activeMinutes`).
- **Capstone step reporting (`SPL-026`):** Multi-stage capstone labs report intermediate milestone completions via `POST /api/internal/capstone-step` (`{ uid, labId, step, totalSteps }`), stored independently of regular solved progress so learners can track chain milestones without revealing flags early.

---

## 6. Spec-Code Synchronization Rule (`SPL-029`, `SPL-030`)

Any Pull Request that adds or modifies a template route, SQLite table, module API, or `/api/*` response contract **MUST** update the corresponding file under `docs/specs/` in the same PR. Reviewers verify spec parity as part of the PR checklist before merge.
