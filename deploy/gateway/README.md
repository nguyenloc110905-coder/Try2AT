# Try2AT Sticky Wildcard Lab Gateway

Production edge gateway templates (**Caddy** and **Envoy**) enforcing strict origin separation and deterministic session affinity for horizontally scaled lab runtimes.

## 1. Wildcard Domain Separation (Invariant 9)

| Surface                 | Domain               | Cookies & Isolation                                                                              |
| ----------------------- | -------------------- | ------------------------------------------------------------------------------------------------ |
| Portal & Web UI         | `academy.try2at.com` | Host-only `psess` session cookies; never scoped to a parent domain                               |
| Ephemeral Lab Sandboxes | `*.labs-try2at.net`  | Separate eTLD+1 domain; `COOP: same-origin`, `CORP: same-origin`, `Referrer-Policy: no-referrer` |

Because `*.labs-try2at.net` shares no registrable domain with `academy.try2at.com`, XSS or cookie-manipulation exploits executed inside a learner lab can never read or overwrite Academy session cookies.

## 2. Sticky Session Affinity Routing

Class A serverless `lab-hub` replicas use in-memory SQLite (`LAB_STORAGE=memory`) per tenant for zero-disk isolation and instant cold starts. To guarantee tenant state survives across requests when scaled horizontally (`maxScale > 1`), both gateways and Cloud Run pin traffic deterministically:

1. **`X-Try2AT-Tenant` header** — Used by Portal Repeater proxy and live traffic polling to hash directly to the tenant's replica.
2. **`lb_affinity` cookie** — `HttpOnly; Secure; SameSite=Lax` sticky cookie for interactive browser requests to `<instance-slug>.labs-try2at.net`.
3. **`<instance-slug>` host hash (`:authority`)** — Deterministic fallback on the first request before the cookie is issued, and routing key for Class B (`b-<slug>.labs-try2at.net`) orchestrator pools.
4. **Cloud Run `sessionAffinity`** — `deploy/cloud-run/service-lab-hub.yaml` enables `run.googleapis.com/sessionAffinity: "true"` for managed serverless deployments.

## 3. Edge Hardening & `X-Forwarded-For` Sanitization

- **TLS**: Wildcard certificate for `*.labs-try2at.net` provisioned via ACME DNS-01 (`Caddyfile`) or mounted TLS 1.2/1.3 cert chain (`envoy.yaml`) with HSTS enabled.
- **Header Sanitization**:
  - Caddy strips inbound `X-Forwarded-For`, `X-Real-IP`, and `Forwarded`, then writes `{remote_host}`.
  - Envoy sets `use_remote_address: true` and `xff_num_trusted_hops: 0` so spoofed client `X-Forwarded-For` values cannot bypass Portal rate limits.
- **Admin API**: Bound strictly to loopback (`127.0.0.1:2019` for Caddy, `127.0.0.1:9901` for Envoy).

## 4. Upstream Health Checks

| Cluster          | Probe Path         | Interval / Timeout | Purpose                                             |
| ---------------- | ------------------ | ------------------ | --------------------------------------------------- |
| `portal_cluster` | `GET /api/healthz` | `15s` / `3s`       | Deep readiness check (store + catalog loaded)       |
| `lab_hub_pool`   | `GET /healthz`     | `15s` / `3s`       | Serverless lab-hub replica liveness & pool eviction |
| `class_b_pool`   | `GET /healthz`     | `15s` / `3s`       | Orchestrator Class B pool readiness                 |

## 5. Staging Burn-In & Disaster-Recovery Quick Reference

Run these self-contained SRE verification drills prior to any staging or production promotion:

- **`npm run staging:burnin`** — Runs `cli/staging-burnin.ts`, booting ephemeral Portal, Serverless Lab Hub, Orchestrator (Class B), Admin Bot, and local OTLP/HTTP collector servers to verify:
  1. Stripe HMAC billing webhook lifecycle (`checkout.session.completed`, replay idempotency, `invoice.payment_failed`, `customer.subscription.deleted`).
  2. Enterprise Org invite consent privacy (`/leaderboard`, `/report.csv`) and SAML 2.0 Exclusive C14N + assertion replay rejection (`401 assertion_replayed`).
  3. Exam-only target isolation (`18` public labs, `0` `ch90-exam-*` targets) and certificate verification/revocation (`410` PDF download after revoke).
  4. Orchestrator Class B sandbox launch/terminate lifecycle and Bot service queue health.
  5. OpenTelemetry OTLP/HTTP trace span delivery to `/v1/traces`.
  6. 100-user concurrent load stress profile (`>= 500` requests, `0%` error rate, `p95 < 1500ms`).
- **`npm run dr:check`** — Runs `cli/dr-check.ts`, executing an automated canonical JSON backup, SHA-256 manifest verification, simulated primary store wipe, cold restore, and 100% parity verification across users, progress, certificates, entitlements, organizations, and audit logs.
