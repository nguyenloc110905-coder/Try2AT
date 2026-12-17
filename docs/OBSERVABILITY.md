# Try2AT Observability, Metrics, Alerting & SRE Standards

This document defines the logging schema, distributed tracing propagation, metrics catalog, SLOs, dashboards, log retention/rotation policies, and alerting rules for the Try2AT Web Security Academy platform (`OBS-001` through `OBS-037`).

---

## 1. Structured Logging Standard (`OBS-001` – `OBS-009`)

### 1.1 Log Format Decision (`OBS-001`)

All backend services (`portal`, `orchestrator`, `lab-shop`, `hr-portal`, `bot`) emit **newline-delimited JSON (NDJSON)** to `stdout` / `stderr` via [`core/logger.ts`](../core/logger.ts).

Canonical fields on every record:

| Field                                       | Type                             | Required   | Description                                                                                                |
| :------------------------------------------ | :------------------------------- | :--------- | :--------------------------------------------------------------------------------------------------------- |
| `ts`                                        | ISO-8601 string                  | Yes        | UTC timestamp (`new Date().toISOString()`)                                                                 |
| `level`                                     | `debug \| info \| warn \| error` | Yes        | Severity level (dynamically configurable via `LOG_LEVEL`)                                                  |
| `service`                                   | string                           | Yes        | Originating component (`portal`, `orchestrator`, `lab-shop`, `bot`)                                        |
| `msg`                                       | string                           | Yes        | Human-readable summary (redacted)                                                                          |
| `event`                                     | string                           | Optional   | Machine-parseable event name (`http_request`, `lab_launch`, `lab_destroy`, `capstone_step`, `flag_submit`) |
| `requestId`                                 | string                           | Yes (HTTP) | Per-request correlation ID (`X-Request-Id`)                                                                |
| `traceId`                                   | string                           | Yes (HTTP) | Cross-service distributed trace ID (`X-Trace-Id` / W3C `traceparent`)                                      |
| `uid`                                       | string \| null                   | Optional   | Authenticated Try2AT user ID (never raw email)                                                             |
| `labId`                                     | string \| null                   | Optional   | Target lab identifier                                                                                      |
| `method` / `path` / `status` / `durationMs` | string / number                  | HTTP       | Normalized HTTP telemetry                                                                                  |

### 1.2 Service Coverage (`OBS-002` – `OBS-004`)

- **Portal (`apps/portal/app.ts`, `apps/portal/http.ts`)**: Logs every HTTP request with `requestId`, `traceId`, `method`, `path`, `status`, `durationMs`, `uid`, `labId`.
- **Orchestrator (`apps/orchestrator/`)**: Emits structured `lab_launch`, `lab_ready`, `lab_destroy`, `lab_evict`, and `launch_failed` records carrying `traceId`, `uid`, `labId`, `instanceId`, `durationMs`, and `reason`.
- **Lab Apps (`apps/lab-shop/`, `apps/hr-portal/`)**: Emits structured request & capstone milestone step telemetry (`capstone_step`) carrying `labId`, `tenantUid`, `stepIndex`, and `traceId` without ever logging derived flags.

### 1.3 Distributed Trace Propagation (`OBS-005` – `OBS-006`)

- `extractTraceContext(headers)` in `core/logger.ts` accepts incoming `X-Request-Id`, `X-Trace-Id`, or W3C `traceparent` (`00-<32-hex-traceId>-<16-hex-spanId>-<flags>`), minting a UUID if absent.
- Every Portal HTTP response echoes `X-Request-Id` and `X-Trace-Id`.
- Outbound service-to-service calls (Portal → Orchestrator → Lab) attach correlation headers via `injectTraceHeaders(ctx)` so a single learner action can be traced end-to-end across all services.

### 1.4 Dynamic Log Levels (`OBS-007`)

- Configured via `LOG_LEVEL=debug|info|warn|error` (default: `info`).
- Runtime updates supported via `setGlobalLogLevel(level)` or `logger.setLevel(level)` without rebuilding or redeploying images.

### 1.5 Automatic Secret, Flag & PII Redaction (`OBS-008`, `OBS-009`, `SEC-053`)

`core/logger.ts` enforces zero-secret logging at both object-field and serialized-string layers:

- **Redacted keys (case-insensitive)**: `authorization`, `cookie`, `set-cookie`, `x-internal-key`, `x-api-key`, `password`, `passwd`, `pwd`, `secret`, `token`, `access_token`, `refresh_token`, `id_token`, `api_key`, `master_secret`, `lab_secret`, `private_key`, `client_secret`, `firebase_service_account_json`, `psess`, `credential`.
- **Redacted text patterns**: `FLAG{...}` → `FLAG{[REDACTED]}`, `Bearer <token>` → `Bearer [REDACTED]`, `try2at_<token>` → `try2at_[REDACTED]`, `psess=<val>` → `psess=[REDACTED]`, PEM private keys → `[REDACTED_PRIVATE_KEY]`, and all registered runtime secrets (`MASTER_SECRET`, `INTERNAL_API_KEY`, rotation grace keys).
- **PII protection**: Email addresses are automatically redacted (`[REDACTED_EMAIL]`) in `debug` logs (and optionally across all levels via `redactEmailsAlways: true`). Verified automatically by `apps/portal/observability-security.test.ts`.

---

## 2. Log Aggregation, Retention & Disk Protection (`OBS-010` – `OBS-012`)

- **Aggregation (`OBS-010`)**:
  - Cloud Run / Firebase Functions stream stdout JSON directly into Google Cloud Logging (queryable by `jsonPayload.uid`, `jsonPayload.traceId`, `jsonPayload.labId` across services).
  - Hybrid VPS deployments ship Docker `json-file` logs via Fluent Bit / Promtail into Cloud Logging or Loki, indexed by `service`, `level`, `uid`, and `traceId`.
- **Retention Policy (`OBS-011`)**:
  - Operational application logs (`info`/`warn`/`error`): **30 days** automatic TTL deletion.
  - Debug logs: **7 days** TTL.
  - Security & admin audit logs (`audit_logs` collection + security sink): **90 days** retention aligned with the Try2AT Privacy Policy.
- **Disk Exhaustion Prevention (`OBS-012`)**:
  - Docker daemon configured with bounded rotation:
    ```json
    {
      "log-driver": "json-file",
      "log-opts": { "max-size": "20m", "max-file": "5" }
    }
    ```
  - Host `logrotate` rotates Caddy access logs and systemd journal (`SystemMaxUse=500M`), capping total host log footprint under 1.5 GB even under sustained 30-day peak traffic.

---

## 3. Metrics Catalog (`OBS-013` – `OBS-022`)

Exposed by `core/metrics.ts` at `GET /api/metrics`:

- **Format**: Prometheus text exposition (`text/plain; version=0.0.4; charset=utf-8`) by default, or structured JSON via `GET /api/metrics?format=json`.
- **Access Control (`OBS-026`)**: Strictly gated by `requireStaffOrInternalKey` — requires EITHER a valid `X-Internal-Key` (Prometheus / Cloud Monitoring scraper) OR an authenticated `staff` session/token. Anonymous requests receive `401`; student accounts receive `403`.
- **Deep Readiness Probe**: `GET /api/healthz` returns `ok`, `version`, `commit`, `uptimeSeconds`, `storeMode`, `labsLoaded`, and sanitized `firebaseHealth` (`initialized`, `mode`, `configured`, `hasAuth`, `hasFirestore`) with zero secrets.

| Metric Name                                 | Type      | Labels                                | Covers                                         |
| :------------------------------------------ | :-------- | :------------------------------------ | :--------------------------------------------- |
| `try2at_http_requests_total`                | Counter   | `method`, `route`, `status`           | `OBS-016` API throughput & status distribution |
| `try2at_http_errors_total`                  | Counter   | `route`, `status_class` (`4xx`/`5xx`) | `OBS-016` API error rates by endpoint          |
| `try2at_http_request_duration_ms`           | Histogram | `le` (`5..5000`, `+Inf`)              | `OBS-017` API latency histogram                |
| `try2at_http_request_duration_quantile_ms`  | Gauge     | `quantile` (`0.5`, `0.95`, `0.99`)    | `OBS-017` Rolling p50 / p95 / p99 latency      |
| `try2at_lab_launches_total`                 | Counter   | `lab_id`                              | `OBS-014` Lab launches per lab                 |
| `try2at_lab_active_instances`               | Gauge     | —                                     | `OBS-018` Currently running lab instances      |
| `try2at_orchestrator_queue_depth`           | Gauge     | —                                     | `OBS-019` Pending launch queue length          |
| `try2at_orchestrator_launch_failures_total` | Counter   | `reason`                              | `OBS-020` Instance creation failures by cause  |
| `try2at_flag_submissions_total`             | Counter   | `lab_id`, `outcome`                   | `OBS-015` Solve rates & submission spikes      |
| `try2at_rate_limit_hits_total`              | Counter   | `scope`                               | `OBS-034` Brute-force / rate-limit telemetry   |
| `try2at_process_uptime_seconds`             | Gauge     | —                                     | Service uptime & restart detection             |

Additional platform metrics:

- **Learner & Pedagogical Analytics (`OBS-013`, `OBS-015`)**: Daily/Weekly Active Users (DAU/WAU), solve rate per lab, stuck learners, and hint usage served via `/api/admin/analytics` and `/api/admin/metrics` (`requireStaff`).
- **VPS Host Telemetry (`OBS-021`)**: Exported via `node_exporter` (CPU utilization, RAM available/swap, disk usage `%`, network RX/TX).
- **Firebase Daily Cost (`OBS-022`)**: Exported via GCP Cloud Billing export to BigQuery / Cloud Monitoring budget alerts (Firestore reads/writes, Functions invocations, Hosting egress).

---

## 4. Service Level Objectives (SLOs) & Error Budgets

| Service Indicator (SLI)                     | Target SLO     | 30-Day Error Budget     | Measurement Source                          |
| :------------------------------------------ | :------------- | :---------------------- | :------------------------------------------ |
| Portal API Availability (non-5xx)           | **99.9%**      | 43.2 min / month        | `try2at_http_requests_total`                |
| Portal API Latency (P95)                    | **< 300 ms**   | 5% slow requests        | `try2at_http_request_duration_ms`           |
| Lab Launch Success Rate                     | **>= 99.0%**   | 1% failed launches      | `try2at_orchestrator_launch_failures_total` |
| Lab Launch Cold-Start P95                   | **< 10 s**     | 5% slow starts          | Orchestrator `lab_ready` duration           |
| Automated Lab Verification (`verify --all`) | **100% green** | 0 broken published labs | Scheduled CI verifier                       |

---

## 5. Dashboards (`OBS-023` – `OBS-026`)

All dashboards require authenticated SSO / IAM or Portal `staff` RBAC — **no public dashboard URLs** (`OBS-026`):

1. **Operations Health Dashboard (`OBS-023`)**: Single-pane view of Portal uptime, RPS, 5xx error rate, p50/p95/p99 latency, active lab instances, orchestrator queue depth, launch failure rate, and VPS CPU/RAM/Disk.
2. **Pedagogical / Instructor Dashboard (`OBS-024`)**: Built into Portal `/admin` (`/api/admin/analytics`, `/api/admin/overview`) showing cohort progress, hardest labs by solve rate & wrong-submit ratio, stuck learners, and pending anti-cheat review queue before each class session.
3. **FinOps / Cost Dashboard (`OBS-025`)**: Daily Firebase Firestore reads/writes, Cloud Functions invocations, Cloud Run CPU-seconds, and VPS spend plotted against monthly budget forecast.

---

## 6. Alerting Channels & Prometheus Alert Rules (`OBS-027` – `OBS-037`)

### 6.1 Alert Routing (`OBS-027`)

- **Primary Ops Channel**: Private `#try2at-ops-alerts` (Slack / Discord webhook) with all on-call engineers enrolled.
- **P0 / Security Escalation**: Immediate SMS / PagerDuty / phone escalation for `SEV-1` container escape (`OBS-035`) and total Portal outage (`OBS-029`).
- **Threshold Calibration (`OBS-037`)**: Every 30 days after production traffic, review alert firing history, silence/tune false positives, and adjust thresholds based on empirical P95 baselines so alert fatigue stays near zero.

### 6.2 Prometheus / Cloud Monitoring Alert Rules (`OBS-028` – `OBS-036`)

```yaml
groups:
  - name: try2at-platform-alerts
    interval: 30s
    rules:
      # OBS-028: Scheduled lab contract verification failure
      - alert: Try2ATLabVerificationFailed
        expr: try2at_lab_verify_status == 0
        for: 2m
        labels:
          { severity: critical, runbook: 'docs/runbooks/INCIDENT-RESPONSE.md#lab-launch-failure' }
        annotations:
          summary: 'Published lab failed automated intended/negative verification'

      # OBS-029: Portal API 5xx error rate > 2% for 5 minutes
      - alert: Try2ATPortalHighErrorRate
        expr: |
          sum(rate(try2at_http_errors_total{status_class="5xx"}[5m]))
          / clamp_min(sum(rate(try2at_http_requests_total[5m])), 1) > 0.02
        for: 5m
        labels:
          { severity: critical, runbook: 'docs/runbooks/INCIDENT-RESPONSE.md#portal-unreachable' }
        annotations:
          summary: 'Portal API 5xx error rate exceeds 2%'

      # OBS-030: Orchestrator launch queue backlog
      - alert: Try2ATOrchestratorQueueBacklog
        expr: try2at_orchestrator_queue_depth > 15
        for: 3m
        labels: { severity: warning, runbook: 'docs/runbooks/INCIDENT-RESPONSE.md#queue-backlog' }
        annotations:
          summary: 'Lab launch queue depth > 15 for 3 minutes'

      # OBS-031: Instance launch failure rate > 10%
      - alert: Try2ATLabLaunchFailureSpike
        expr: |
          sum(rate(try2at_orchestrator_launch_failures_total[10m]))
          / clamp_min(sum(rate(try2at_lab_launches_total[10m])), 1) > 0.10
        for: 5m
        labels:
          { severity: critical, runbook: 'docs/runbooks/INCIDENT-RESPONSE.md#lab-launch-failure' }
        annotations:
          summary: 'Lab container launch failure rate > 10%'

      # OBS-032: VPS disk usage > 80%
      - alert: Try2ATVpsDiskHigh
        expr: (1 - (node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"})) > 0.80
        for: 5m
        labels: { severity: warning, runbook: 'docs/runbooks/DISK-FULL.md' }
        annotations:
          summary: 'VPS root disk usage exceeded 80%'

      # OBS-033: VPS RAM usage > 85%
      - alert: Try2ATVpsMemoryHigh
        expr: (1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) > 0.85
        for: 5m
        labels: { severity: warning, runbook: 'docs/runbooks/INCIDENT-RESPONSE.md#queue-backlog' }
        annotations:
          summary: 'VPS RAM utilization exceeded 85%'

      # OBS-034: Sudden spike in flag submissions / brute force
      - alert: Try2ATFlagSubmitAnomaly
        expr: sum(rate(try2at_flag_submissions_total{outcome!="correct"}[5m])) > 2
        for: 3m
        labels: { severity: warning, category: security }
        annotations:
          summary: 'Abnormal rate of failed/rate-limited flag submissions detected'

      # OBS-035: P0 Suspicious container escape / unauthorized egress signal
      - alert: Try2ATContainerSecurityAnomaly
        expr: increase(try2at_container_security_violation_total[5m]) > 0
        for: 0m
        labels:
          {
            severity: page,
            priority: P0,
            runbook: 'docs/runbooks/INCIDENT-RESPONSE.md#container-compromise',
          }
        annotations:
          summary: 'P0 SECURITY: Suspicious container activity or isolation violation detected'

      # OBS-036: Daily Firebase spend exceeds 80% of daily budget
      - alert: Try2ATFirebaseBudgetWarning
        expr: try2at_firebase_daily_cost_usd > try2at_firebase_daily_budget_usd * 0.80
        for: 15m
        labels: { severity: warning, category: finops }
        annotations:
          summary: 'Daily Firebase spend exceeded 80% of configured budget'
```
