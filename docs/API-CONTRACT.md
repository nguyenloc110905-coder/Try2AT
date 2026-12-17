# Try2AT Portal API Contract

This document defines the canonical HTTP/JSON API contract for the Try2AT Portal server (`apps/portal`). Every public, authenticated, staff/admin, and internal endpoint adheres to the standards below.

## 1. Architecture & Server-Only Boundaries (`API-001`..`API-005`)

- **Singleton Admin SDK (`core/firebase.ts`)**: Firebase Admin SDK is initialized once per process via `adminApp()` (`getApps().length ? getApp() : initializeApp(...)`).
- **Strict Server-Only Boundary (`core/client-boundary.test.ts`, `cli/check-flag-security.ts`)**: `core/*`, `apps/portal/*`, `firebase-admin`, `better-sqlite3`, and `node:crypto` are strictly forbidden inside `apps/web/*` client bundles and automatically verified in CI.
- **Centralized Data Access (`core/store.ts`)**: Every persistence read/write goes through `PortalStore` (`MemoryStore` in dev/test, `firestoreStore` in production).
- **Explicit Authenticated `uid`**: Every mutation method in `PortalStore` and `LabsService` receives the server-verified `uid` as an explicit parameter — never parsed from untrusted request bodies.

## 2. Transport Standards, Headers & Observability (`API-011`, `API-014`..`API-018`)

### Security & Traceability Headers (All Responses)

| Header                   | Value                                                      | Purpose                                                                         |
| ------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `X-Request-Id`           | UUIDv4 or sanitized client token (`^[a-zA-Z0-9_-]{1,64}$`) | End-to-end correlation across HTTP response, error payload, and structured logs |
| `X-Content-Type-Options` | `nosniff`                                                  | Prevents MIME sniffing                                                          |
| `X-Frame-Options`        | `DENY`                                                     | Prevents clickjacking                                                           |
| `Referrer-Policy`        | `no-referrer`                                              | Prevents leaking sensitive URLs/tokens                                          |
| `Cache-Control`          | `no-store`                                                 | Prevents caching sensitive API responses                                        |

### Body Size Enforcement (`API-011`)

- **Default JSON limit**: `32 KB` across all endpoints. Oversized payloads are rejected early at the streaming body-parser layer with `413 payload_too_large`.
- **Lab notes (`POST /api/labs/:id/notes`)**: `16 KB` strict limit (enforced at both JSON parser and UTF-8 byte validation).

### Structured Logging & Secret Redaction (`API-014`..`API-016`)

- Every request emits structured metadata `{ ts, level, event, requestId, method, path, status, durationMs, uid, labId }`.
- Request bodies, cookies, `Authorization`, `X-Internal-Key`, `MASTER_SECRET`, and `FLAG{...}` tokens are **never** logged and are scrubbed via `redactSecrets()`.

### Outbound Timeouts (`API-018`)

- All outbound HTTP calls use `fetchWithTimeout(url, init, timeoutMs)` (default `5000 ms`, `AbortSignal.timeout`).

## 3. Authentication & CSRF

| Mechanism            | Header / Cookie                                                          | Scope                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Browser Session      | `Cookie: psess=<hmac-signed>` (`HttpOnly; SameSite=Lax; Secure` in prod) | Learner & Staff web sessions; state-changing requests require `X-Requested-With: fetch` and valid `Origin`/`Referer` matching `WEB_ORIGIN` |
| Personal API Token   | `Authorization: Bearer try2at_<32-hex>`                                  | CLI/programmatic learner/staff access; bypasses browser CSRF                                                                               |
| Internal Service Key | `X-Internal-Key: <secret>`                                               | `/api/internal/*` and `POST /api/labs/:id/steps` ONLY; verified with `crypto.timingSafeEqual`; never accepts user cookies or API tokens    |

## 4. Standardized Error Response & Error Code Catalog (`API-006`..`API-010`)

Every error returns a uniform JSON envelope without stack traces, database collection names, or SQL queries (and carries the trace ID in the `X-Request-Id` response header so identical error cases remain byte-identical):

```json
{
  "error": "Thông báo tiếng Việt thân thiện cho người dùng.",
  "code": "rate_limited",
  "retryAfterSeconds": 240
}
```

| Code                    | HTTP | Meaning                                                                                 |
| ----------------------- | ---- | --------------------------------------------------------------------------------------- |
| `bad_request`           | 400  | Schema validation error or invalid JSON                                                 |
| `bad_input`             | 400  | Missing required update fields                                                          |
| `invalid_cursor`        | 400  | Malformed or tampered pagination cursor                                                 |
| `invalid_limit`         | 400  | Non-integer or `< 1` pagination limit                                                   |
| `unauthenticated`       | 401  | Missing or invalid session cookie                                                       |
| `invalid_invite`        | 401  | Missing, expired, revoked, or consumed invite code (constant non-leaking response)      |
| `invalid_identity`      | 401  | Unverified Firebase ID token                                                            |
| `invalid_token`         | 401  | Invalid, expired, or revoked personal API token                                         |
| `session_revoked`       | 401  | Session revoked by user or admin                                                        |
| `missing_internal_key`  | 401  | Missing `X-Internal-Key` on internal route                                              |
| `forbidden`             | 403  | Insufficient role (`requireRole`)                                                       |
| `csrf`                  | 403  | Missing `X-Requested-With: fetch` or disallowed Origin/Referer                          |
| `account_disabled`      | 403  | Account disabled by staff                                                               |
| `lab_locked`            | 403  | Lab gated by unsolved prior-chapter capstone (`requiredCapstones` included)             |
| `hint_locked`           | 403  | Hint unlock condition not met (`condition` included; text never leaked)                 |
| `capstone_no_hints`     | 403  | Hints disabled for capstone labs                                                        |
| `writeup_locked`        | 403  | Writeup requires solve or 7 days elapsed                                                |
| `invalid_internal_key`  | 403  | Wrong `X-Internal-Key`                                                                  |
| `internal_network_only` | 403  | Internal route called from non-private IP when `INTERNAL_REQUIRE_PRIVATE_IP=1`          |
| `not_found`             | 404  | Resource missing or unpublished/unhealthy lab (identical 404 to avoid existence oracle) |
| `invite_taken`          | 409  | Invite code already bound to another identity                                           |
| `HANDLE_TAKEN`          | 409  | Public handle already claimed                                                           |
| `payload_too_large`     | 413  | Request body exceeds `32 KB` (or `16 KB` for notes)                                     |
| `rate_limited`          | 429  | Rate limit exceeded (`Retry-After` header + `retryAfterSeconds` field)                  |
| `internal`              | 500  | Unexpected server error (sanitized)                                                     |
| `runtime_unavailable`   | 503  | Lab runtime / orchestrator unavailable                                                  |

## 5. Rate Limiting (`API-012`, `API-013`, `API-034`, `API-037`)

Rate-limit counters are persisted atomically via `PortalStore.rateHitInfo` (Firestore transaction with `expireAt` TTL in production; file-backed JSON in `MemoryStore(file)`).

### Standard Headers on Rate-Limited Endpoints

- `X-RateLimit-Limit`: Maximum requests allowed in window
- `X-RateLimit-Remaining`: Remaining requests in current window (`0` when blocked)
- `X-RateLimit-Reset`: Unix epoch seconds when current window resets
- `Retry-After`: Seconds to wait before retrying (included on `429`)

### Configured Quotas

| Endpoint                            | Key Scope             | Quota                        | Window     |
| ----------------------------------- | --------------------- | ---------------------------- | ---------- |
| `POST /api/labs/:id/submit`         | `(uid, labId)`        | 10 requests                  | 5 minutes  |
| `POST /api/labs/:id/reset`          | `(uid, labId)`        | 5 requests                   | 5 minutes  |
| `POST /api/login`                   | IP                    | 10 requests                  | 5 minutes  |
| `POST /api/register`                | IP                    | 20 requests                  | 5 minutes  |
| `POST /api/auth/social`             | IP                    | 20 requests                  | 5 minutes  |
| `POST /api/auth/password-reset`     | IP / Email            | 5 / 3 requests               | 15 minutes |
| `POST /api/internal/activity-ping`  | `(labId, uid)`        | 60 requests (+ 30s throttle) | 1 minute   |
| `POST /api/internal/capstone-step`  | `(labId, uid)`        | 60 requests                  | 1 minute   |
| `POST /api/internal/instance-state` | `(labId, instanceId)` | 120 requests                 | 1 minute   |

## 6. Cursor-Based Pagination

Supported across `GET /api/labs`, `GET /api/admin/users`, `GET /api/admin/suspicious`, `GET /api/admin/audit-logs`, `GET /api/staff/reviews`, `GET /api/staff/submissions`, and `GET /api/staff/events`.

- **Query parameters**:
  - `limit`: integer in `[1, 100]`, default `20`
  - `cursor`: opaque URL-safe base64 token returned as `nextCursor` (invalid tokens return `400 invalid_cursor`)
  - `paginated=1`: opts into the standardized cursor envelope on legacy array endpoints (`GET /api/admin/audit-logs` always returns the envelope)
- **Envelope**:
  ```json
  {
    "items": [],
    "nextCursor": "eyJ2IjoxLCJvIjoyMH0",
    "limit": 20,
    "total": 45
  }
  ```
- **Headers**: `X-Total-Count`, `X-Pagination-Limit`, and `X-Next-Cursor` (when `nextCursor !== null`).

## 7. Endpoint Summary & Idempotency

| Group         | Endpoint                                                                                                                                                                                                                                                                                                                          | Auth                   | Notes / Idempotency                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Health        | `GET /api/healthz`, `GET /healthz`, `GET /api/version`                                                                                                                                                                                                                                                                            | Public                 | Unauthenticated liveness/readiness & build version                                                                              |
| Auth          | `GET /api/auth/config`, `POST /api/login`, `POST /api/register`, `POST /api/auth/social`, `POST /api/auth/password-reset`, `POST /api/logout`, `POST /api/logout-all`                                                                                                                                                             | Public / Session       | Non-leaking invite & password reset responses                                                                                   |
| Account       | `GET/PATCH /api/me`, `POST /api/me/accept-rules`, `GET /api/me/progress`, `GET /api/me/summary`, `GET /api/me/analytics`, `GET /api/me/activity`, `/api/me/tokens`, `/api/me/sessions`, `GET /api/me/security`                                                                                                                    | Session / Token        | Strictly scoped to authenticated `uid`                                                                                          |
| Labs          | `GET /api/labs`, `GET /api/labs/:id`, `GET /api/labs/:id/instance`                                                                                                                                                                                                                                                                | Session / Token        | Sorted by chapter/mode/id; capstone tags hidden; 404 unpublished, 403 locked                                                    |
| Lab Actions   | `POST /api/labs/:id/open`, `POST /api/labs/:id/launch`, `POST /api/labs/:id/heartbeat`, `POST /api/labs/:id/reset`                                                                                                                                                                                                                | Session / Token        | Repeated `open` preserves `firstOpenAt`; repeated `reset` is idempotent                                                         |
| Flags         | `POST /api/labs/:id/submit`                                                                                                                                                                                                                                                                                                       | Session / Token        | Trims whitespace, constant-time `timingSafeEqual`, anti-oracle identical wrong response, idempotent solve preserving `solvedAt` |
| Hints & Notes | `GET /api/labs/:id/hints`, `POST /api/labs/:id/hints/:level`, `GET /api/labs/:id/writeup`, `GET/POST /api/labs/:id/notes`                                                                                                                                                                                                         | Session / Token        | Server-enforced unlock gates; locked content never returned                                                                     |
| Steps         | `GET /api/labs/:id/steps` (learner), `POST /api/labs/:id/steps` (internal)                                                                                                                                                                                                                                                        | Session / Internal Key | Learner receives only numeric counts; internal reporting is idempotent                                                          |
| Staff         | `GET /api/staff/reviews`, `GET /api/staff/submissions`, `GET /api/staff/events`                                                                                                                                                                                                                                                   | `requireRole('staff')` | Cursor pagination supported                                                                                                     |
| Admin         | `GET /api/admin/users` (`?q=`), `GET /api/admin/users/:uid`, `POST /api/admin/users/:uid/disable`, `PATCH /api/admin/users/:uid/role`, `DELETE /api/admin/users/:uid`, `GET /api/admin/suspicious`, `GET /api/admin/stats`, `GET /api/admin/audit-logs`, `GET /api/admin/health`, `GET /api/admin/metrics`, `/api/admin/invites*` | `requireRole('staff')` | Full RBAC enforcement & audit logging                                                                                           |
| Internal      | `POST /api/internal/activity-ping`, `POST /api/internal/capstone-step`, `POST /api/internal/instance-state`, `GET /api/internal/lab-manifest/:labId`                                                                                                                                                                              | `X-Internal-Key`       | See [INTERNAL-CONTRACTS.md](./INTERNAL-CONTRACTS.md)                                                                            |
