# Try2AT Internal Service-to-Service Contracts (`INT-001`..`INT-025`)

This specification governs every internal boundary and service-to-service call between the Try2AT Portal, Lab Hub (Class A/C/D), Class B Orchestrator, and Admin Bot. Shared TypeScript types and Zod validators live in [`core/internal-contract.ts`](../core/internal-contract.ts) and the Portal handlers live in [`apps/portal/routes/internal.ts`](../apps/portal/routes/internal.ts).

## 1. Core Security Principles (`INT-001`, `INT-003`, `INT-012`, `INT-014`)

1. **Labs are untrusted by design (`INT-012`)**: Every lab intentionally contains exploitable vulnerabilities. Portal treats every payload arriving from a lab runtime with the same strict schema validation (`zod .strict()`) and rate limits as untrusted public input.
2. **Closed reverse-call exception list (`INT-003`)**: Lab runtimes have **no** reverse calls to Portal except the two explicitly key-protected signal endpoints:
   - `POST /api/internal/activity-ping`
   - `POST /api/internal/capstone-step` (alias: `POST /api/labs/:id/steps`)
     Orchestrator/worker components may additionally call:
   - `POST /api/internal/instance-state`
   - `GET /api/internal/lab-manifest/:labId`
3. **Lab runtimes NEVER write progress directly (`INT-014`)**: Labs emit narrow signals only. Portal alone decides whether to increment `activeMinutes` (bounded by server clock & 30s throttle) or record a capstone step index (stored separately from `progress.solvedAt`). A compromised lab can never mark a lab solved.
4. **Zero secret leakage into labs (`INT-008`, `INT-009`)**: Portal never passes `MASTER_SECRET`, `PREVIOUS_MASTER_SECRETS`, user session cookies, personal API tokens, Firebase Admin credentials, or admin keys into any lab runtime or container.

## 2. Trust Boundaries & Call-Direction Diagram (`INT-002`)

```mermaid
flowchart LR
  subgraph Public["Public Internet (Untrusted)"]
    Learner["Learner Browser / CLI"]
  end

  subgraph ControlPlane["Trusted Control Plane (Private VPC)"]
    Portal["Try2AT Portal API\n(holds MASTER_SECRET & Firestore Admin)"]
    Store[("Firestore / SQLite Store")]
    Orch["Class B Orchestrator"]
    Bot["Admin Bot Worker"]
  end

  subgraph DataPlane["Isolated Lab Data Plane (Untrusted / Exploitable)"]
    Hub["Class A/C/D Lab Hub\n(receives labSecret only)"]
    Sandbox["Class B Per-Session Container\n(receives derived FLAG only)"]
  end

  Learner -->|"HTTPS + psess / Bearer try2at_"| Portal
  Learner -->|"HTTPS + short-lived HMAC enter token (120s)"| Hub
  Learner -->|"HTTPS + short-lived HMAC enter token (120s)"| Sandbox

  Portal -->|"Admin SDK (server-only)"| Store
  Portal -->|"X-Internal-Key (provision / reset / status / destroy / extend)"| Orch
  Portal -->|"X-Internal-Key (trigger XSS/CSRF visit)"| Bot
  Portal -->|"Signed enter token (labSecret)"| Hub

  Orch -->|"X-Internal-Key: POST /api/internal/instance-state\nGET /api/internal/lab-manifest/:labId"| Portal
  Hub -.->|"X-Internal-Key ONLY:\nPOST /api/internal/activity-ping\nPOST /api/internal/capstone-step"| Portal
```

## 3. Authentication & Zero-Downtime Key Rotation (`INT-004`, `INT-005`, `INT-023`)

- **Header**: `X-Internal-Key: <high-entropy-secret>` (>= 32 bytes random per service pair, unique per environment: dev / staging / prod).
- **Constant-time verification (`apps/portal/http.ts`)**: `requireInternalKey` uses `safeEqual()` (`crypto.timingSafeEqual` over SHA-256 + raw UTF-8 buffers) and iterates all configured keys without early-exit.
- **Error semantics (`INT-023`)**:
  - Missing `X-Internal-Key` -> `401 missing_internal_key` (even if a valid staff cookie or Bearer token is supplied).
  - Invalid `X-Internal-Key` -> `403 invalid_internal_key`.
  - Non-private source IP when `INTERNAL_REQUIRE_PRIVATE_IP=1` -> `403 internal_network_only`.
- **Zero-Downtime Dual-Key Rotation Procedure (`INT-005`)**:
  1. Generate `KEY_NEW` (32+ random bytes).
  2. Deploy Portal with `INTERNAL_API_KEY=<KEY_NEW>` and `PREVIOUS_INTERNAL_API_KEYS=<KEY_OLD>`. Portal accepts both keys simultaneously.
  3. Roll out `KEY_NEW` to Orchestrator, Lab Hub, and Admin Bot workers.
  4. Verify zero requests use `KEY_OLD` in audit/access logs.
  5. Remove `KEY_OLD` from `PREVIOUS_INTERNAL_API_KEYS` and redeploy Portal.

## 4. Portal -> Lab Hub (Class A Tenant Provisioning & Reset) (`INT-006`..`INT-009`)

### Tenant Provisioning (`INT-006`)

- **Flow**: Portal computes `labSecret = HMAC(MASTER_SECRET, "lab:<labId>")` in memory, signs a 120-second enter token `{ uid, lab, exp }`, and returns the launch URL.
- **Idempotency**: Calling `POST /api/labs/:id/open` or revisiting `/enter?token=...` reuses the existing isolated tenant SQLite DB without wiping learner progress.
- **Error codes**: `401 invalid_token` (expired/tampered enter token), `404 not_found` (unknown lab), `503 runtime_unavailable`.

### Tenant Reset (`INT-007`)

- **Flow**: `POST /api/labs/:id/reset` (rate-limited to 5 req / 5 min per `(uid, labId)`) resets the learner's isolated tenant state cleanly without affecting any other tenant.
- **Idempotency**: Repeated resets converge cleanly to initial seeded state.

### `labSecret` Provisioning & Closed Container Env Allowlist (`INT-008`, `INT-009`, `INT-020`)

- `labSecret` is derived once at deploy/startup for Class A labs (`LAB_SECRET` or `LAB_SECRETS_JSON`) and never stored in Firestore or exposed via `/api/internal/lab-manifest/:labId`.
- Class B containers receive ONLY the derived per-user `FLAG` via container env (never `MASTER_SECRET` or `labSecret`).
- Enforced by `buildSafeLabContainerEnv()` (`core/internal-contract.ts`):

| Allowed Variable        | Purpose                                                           |
| ----------------------- | ----------------------------------------------------------------- |
| `NODE_ENV`              | Runtime mode (`production`)                                       |
| `PORT`                  | Container HTTP listen port                                        |
| `LAB_ID`                | Lab identifier                                                    |
| `LAB_CLASS`             | Isolation class (`A` / `B` / `C` / `D`)                           |
| `LAB_SECRET`            | Class A only — scoped HMAC secret for this lab                    |
| `FLAG`                  | Class B only — derived per-user flag (`FLAG{<20-lowercase-hex>}`) |
| `TENANT_TTL_MS`         | Idle eviction window for in-memory SQLite tenants                 |
| `PORTAL_INTERNAL_URL`   | Private VPC URL for activity-ping / capstone-step                 |
| `LAB_INTERNAL_PING_KEY` | Scoped internal key for lab -> portal signals                     |

**Forbidden (hard failure if present)**: `MASTER_SECRET`, `PREVIOUS_MASTER_SECRETS`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_PROJECT_ID`, `INVITES`, `ADMIN_API_KEY`, `ORCHESTRATOR_ADMIN_KEY`.

## 5. Lab -> Portal Signals (`INT-010`..`INT-014`)

### `POST /api/internal/activity-ping` (`INT-010`, `INT-013`, `INT-014`)

- **Request**: `{ "uid": "u_a", "labId": "ch01-orders-idor" }` (`.strict()` — unknown fields like `solvedAt` or `activeMinutes` return `400 bad_request`).
- **Rate limit**: 60 req / min per `(labId, uid)` (`429 rate_limited` + `Retry-After`).
- **30-second throttle**: At most one ping per 30,000 ms per `(uid, labId)` is accepted and increments `activeMinutes` safely (`+0.5` to `+5.0` min bounded by Portal clock). Burst pings within 30s return `200` with `{ accepted: false, throttled: true, nextAllowedAt, activeMinutes }` and perform zero writes.

### `POST /api/internal/capstone-step` (`INT-011`, `INT-014`)

- **Request**: `{ "uid": "u_a", "labId": "ch01-capstone", "stepIndex": 0, "totalSteps": 3 }`.
- **Idempotency**: Duplicate `(uid, labId, stepIndex)` calls return `200 { ok: true, ..., recorded: false, duplicate: true }` without inflating `completedCount` or duplicating audit logs.
- **Confidentiality**: Responses contain numeric counts only — never step names, hints, or answers.

## 6. Portal <-> Class B Orchestrator (`INT-015`..`INT-019`, `INT-022`)

| Operation                                | Contract                                                                                                 | States / Limits                                                                                                                                              |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Provision (`INT-015`)                    | `POST /instances` `{ uid, labId, flag, ttlMinutes, resources }`                                          | Returns `201 running`, `202 starting` (with `retryAfterSec`), or `202 queued` (with `queuePosition`); errors: `409 already_running`, `503 capacity_exceeded` |
| Status (`INT-016`)                       | `GET /instances/:instanceId`                                                                             | Returns `{ instanceId, state, url, expiresAt, remainingSeconds }`                                                                                            |
| Destroy (`INT-017`)                      | `DELETE /instances/:instanceId`                                                                          | Idempotent; returns `200 { ok: true, state: "stopping" }` (or `200` if already expired)                                                                      |
| Extend (`INT-018`)                       | `POST /instances/:instanceId/extend` `{ addMinutes }`                                                    | Hard cap: **120 minutes total TTL** (`INTERNAL_HTTP_POLICY.maxInstanceExtendMinutes`); exceeding cap returns `400 max_ttl_exceeded`                          |
| Reverse State Callback (`INT-019`)       | `POST /api/internal/instance-state` `{ instanceId, uid, labId, state, url?, expiresAt?, errorMessage? }` | Valid states: `starting`, `running`, `stopping`, `expired`, `error`. Updates `GET /api/labs/:id/instance` and writes redacted audit log.                     |
| Auxiliary / Sidecar Services (`INT-022`) | Declared under `resources.sidecars` in `lab.yaml` (e.g., internal mock SMTP/webhook/DB container)        | Started inside the same isolated per-session container network with zero external ingress and torn down atomically when the primary instance expires.        |

### `GET /api/internal/lab-manifest/:labId`

- Returns `{ manifest, signature, algorithm: "hmac-sha256" }` where `manifest` contains non-secret metadata (`labId`, `version`, `chapter`, `class`, `template`, `theme`, `mode`, `title`, `modules`, `resources`, `flagMode`, `issuedAt`, `expiresAt`).
- Signed using `HMAC-SHA256(INTERNAL_API_KEY, "manifest:" + JSON.stringify(manifest))`, verifiable via `verifyInternalManifest()`.

## 7. Portal -> Admin Bot (`INT-021`)

- **Endpoint**: `POST /bot/visit` authenticated by dedicated `X-Internal-Key`.
- **Request**: `{ "uid": "u_a", "labId": "ch04-xss-stored", "targetUrl": "http://lab.internal/...", "cookies": [...] }`.
- **Security constraints**:
  - `targetUrl` MUST match the lab's exact internal origin allowlist (blocks SSRF to cloud metadata `169.254.169.254`, Portal, or external hosts).
  - Hard navigation timeout: `10 seconds`; memory cap per headless browser context; rate-limited per `(uid, labId)`.

## 8. Retry, Backoff & Timeout Policy (`API-018`, `INT-001`)

Defined in `INTERNAL_HTTP_POLICY` (`core/internal-contract.ts`):

- **Default timeout**: `5,000 ms` (`15,000 ms` for Class B container provisioning; `3,000 ms` for activity-ping).
- **Retries**: Maximum `2` retries with exponential backoff (`250 ms` base, `2,000 ms` cap + jitter) ONLY on network errors, `408`, `502`, `503`, `504` and ONLY for idempotent operations (`activity-ping`, `capstone-step`, `instance-state`, `lab-manifest`, `reset`, `destroy`). Never retry `400`, `401`, `403`, `404`, `413`, or `429`.

## 9. Network Isolation & Security Verification (`INT-023`..`INT-025`)

- **Application layer (`INT-023`)**: Verified in `apps/portal/api-internal.test.ts` — calling every `/api/internal/*` and `POST /api/labs/:id/steps` without `X-Internal-Key` returns `401 missing_internal_key`; wrong key returns `403 invalid_internal_key`.
- **Network layer (`INT-024`, `INT-025`)**:
  - Production reverse proxy / ingress blocks `/api/internal/*` from the public internet (`403`/`404` at edge load balancer).
  - Class B lab containers run on an egress-restricted Docker/VPC network with NO route to Portal's internal admin listener (`INTERNAL_REQUIRE_PRIVATE_IP=1` + `isPrivateOrLoopbackIp()` defense-in-depth).
