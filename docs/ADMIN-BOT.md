# Try2AT Sandboxed Admin Visit Bot (`BOT`)

Architecture decision record (ADR), container & network isolation model, security guardrails, operational sizing, and lab integration guide for `apps/bot/`.

---

## 1. Browser Automation Engine ADR (`BOT-001`)

- **Decision**: Use **Playwright** (`BOT_ENGINE = 'playwright'`) with headless Chromium behind a pluggable `BotBrowserRunner` interface (`apps/bot/runner.ts`).
- **Rationale**:
  1. First-class ephemeral incognito `BrowserContext` per visit (`BOT-013`, `BOT-014`) — zero state leakage across visits or tenants.
  2. Native request interception (`context.route`) and `acceptDownloads: false` (`BOT-010`, `BOT-011`, `BOT-012`).
  3. Clean timeout cancellation and deterministic process teardown (`BOT-018`, `BOT-030`).
  4. Pluggable `MockBotRunner` shares the exact same guardrail, cookie, queue, rate-limit, and telemetry pipeline so VPS-less serverless deployments and CI tests execute deterministically without launching Chromium binaries.

---

## 2. Container & Network Isolation (`BOT-003`..`BOT-005`, `BOT-008`, `BOT-009`)

The Admin Bot MUST run in its own container (`apps/bot/Dockerfile`), never co-located inside a lab application container:

- **Non-Root User (`BOT-004`)**: Runs strictly as unprivileged `botuser` (`USER botuser`), never `root`.
- **Resource Limits (`BOT-005`)**:
  - Memory: `512m` (Chromium `--js-flags=--max-old-space-size=192`, `maxConcurrency=2`)
  - CPU: `1.0` core
  - PIDs: `--pids-limit=128`
  - Root filesystem: `--read-only` with ephemeral `--tmpfs /tmp:rw,noexec,nosuid,size=128m`
  - Linux capabilities: `--cap-drop=ALL --security-opt=no-new-privileges`
- **Network-Layer Isolation (`BOT-008`, `BOT-009`)**:
  - Attached ONLY to an internal Docker bridge network (`internal: true`, zero default gateway / zero internet egress).
  - Firewall / iptables rules permit outbound TCP ONLY to the target lab instance's internal IP/port; Portal, cloud metadata (`169.254.169.254`), host loopback, and public internet are unreachable at L3/L4 even if Chromium were compromised.

---

## 3. Application-Layer Security Guardrails (`BOT-006`..`BOT-018`, `BOT-025`, `BOT-027`)

| Guardrail                                                                | Implementation (`apps/bot/`)                                                                                                                                                                                                                    | Enforcement                                                          |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **Internal Service Auth (`BOT-006`)**                                    | `createBotApp` validates `X-Internal-Key` via constant-time `safeEqual`                                                                                                                                                                         | Missing/invalid key -> `401 Unauthorized`                            |
| **Origin Allowlist (`BOT-007`, `BOT-031`)**                              | `validateBotTargetUrl` requires exact origin match against `guardrails.allowedOrigins`                                                                                                                                                          | Rejected with `403` BEFORE queueing or browser launch                |
| **Portal Origin Protection**                                             | `guardrails.portalOrigins` explicitly denied                                                                                                                                                                                                    | Returns `PORTAL_ORIGIN_BLOCKED` (`403`)                              |
| **SSRF & Metadata Blocking (`BOT-009`, `BOT-033`)**                      | Blocks `169.254.0.0/16`, `metadata.google.internal`, `100.100.100.200`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `127.0.0.0/8` (except explicitly configured `allowedLocalTestHosts`), `::1`, `fc00::/7`, integer/hex IPv4 obfuscations | Returns `METADATA_BLOCKED` or `PRIVATE_IP_BLOCKED` (`403`)           |
| **Scheme Restriction (`BOT-012`)**                                       | Only `http:` and `https:` permitted; blocks `file://`, `gopher://`, `javascript:`, `data:`, `ftp:`                                                                                                                                              | Returns `DISALLOWED_SCHEME` (`403`)                                  |
| **Redirect Interception (`BOT-010`, `BOT-032`)**                         | Every HTTP 3xx redirect and subresource URL is validated via `validateBotRedirect` (max 3 hops)                                                                                                                                                 | Immediately aborts navigation if target leaves allowlist             |
| **Download Blocking (`BOT-011`)**                                        | `acceptDownloads: false` in Playwright policy and `DOWNLOAD_BLOCKED` in runner                                                                                                                                                                  | Zero files ever written to disk                                      |
| **Ephemeral Profiles & Orphan Reaper (`BOT-013`, `BOT-014`, `BOT-030`)** | Unique `profileId` created per visit, unconditionally destroyed in `finally`; periodic `reapOrphans()` sweeps stale handles                                                                                                                     | Verified across 100 consecutive visits -> `active === 0`             |
| **Scoped Admin Cookies (`BOT-015`..`BOT-017`, `BOT-034`)**               | `mintScopedBotCookie` derives HMAC key from `(secret, labId, tenantId, targetOrigin)` and injects cookie ONLY into `targetOrigin`                                                                                                               | Stolen cookie fails verification on any other lab, tenant, or Portal |
| **Hard Timeout (`BOT-018`)**                                             | `AbortController` timer (default `10_000ms`) aborts stalled navigation and releases profile                                                                                                                                                     | Recorded as `timed_out`, returns `504`                               |
| **Minimal Learner Feedback (`BOT-024`, `BOT-025`)**                      | `POST /visit` and `GET /visit/:jobId` return ONLY `{ jobId, ok, status, durationMs }`                                                                                                                                                           | Zero page HTML, headers, cookies, or flags ever returned             |
| **Log Scrubbing (`BOT-026`, `BOT-027`)**                                 | `scrubBotLogText` & `scrubBotUrlForLog` redact `Cookie`, `Authorization`, session tokens, `FLAG{...}`, query secrets, and HTML bodies                                                                                                           | Verified by automated test suite                                     |

---

## 4. Queueing, Rate Limiting, Retries & Telemetry (`BOT-019`..`BOT-022`, `BOT-028`, `BOT-029`)

- **Bounded FIFO Queue (`BoundedVisitQueue`)**: Caps concurrent browser sessions (`maxConcurrency`, default `2`) and waiting jobs (`maxQueueDepth`, default `20`). Excess bursts receive HTTP `503` cleanly without OOM or crash (`BOT-035`).
- **Per-Tenant+Lab Rate Limiter (`BotRateLimiter`)**: Sliding window per `(tenantId, labId)` (default `6 requests / 60s`). Exceeding returns HTTP `429` with `Retry-After` header and `retryAfterMs` (`BOT-022`).
- **Deterministic Retry Policy**: Retries transient browser startup errors at most once with linear backoff; NEVER retries security blocks, invalid URLs, or hard timeouts.
- **Scenarios (`BOT-019`, `BOT-020`)**:
  - Default scenario (`buildDefaultAdminScenario`): opens URL, waits configurable `waitAfterLoadMs` (default 1500ms), closes profile.
  - Custom `lab.yaml` scenario (`parseLabBotScenario`): supports declarative `goto`, `wait`, `click`, and `fill` steps (up to 20 steps; every `goto` re-checked against `guardrails`).
- **Metrics & Alerting (`BOT-028`, `BOT-029`)**:
  - `GET /metrics` (authenticated via `X-Internal-Key`) exports `totalRuns`, `succeeded`, `failed`, `blocked`, `timedOut`, `failureRate`, `avgDurationMs`, `p95DurationMs`, `queueDepth`, `activeBrowsers`, and `orphanProcessesCleaned`.
  - Raises `HIGH_FAILURE_RATE` (`warning` / `critical`) alert when failure rate exceeds threshold (default `35%` over `>= 5` runs).

---

## 5. Lab Integration Example (`BOT-023`, `BOT-024`)

Labs with client-side challenges (XSS, CSRF, Clickjacking) render the reusable learner form via `renderBotSubmitWidget({ actionPath: '/report', lastJobId, lastStatus })` and invoke the bot service over the internal network:

```http
POST http://admin-bot:4300/visit
Content-Type: application/json
X-Internal-Key: <BOT_INTERNAL_KEY>

{
  "url": "https://lab-xss-01.try2at.internal/comments/42",
  "labId": "lab-xss-01",
  "tenantId": "learner-uid-123"
}
```
