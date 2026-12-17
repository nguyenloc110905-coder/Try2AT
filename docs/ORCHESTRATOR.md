# Try2AT Lab Instance Orchestrator (`apps/orchestrator/`)

Production-grade lifecycle orchestrator for Try2AT Web Security Academy lab environments (`ORC-001`..`ORC-060`). Supports **both VPS-less Serverless Mode (default)** and **Hardened Container Orchestration Mode** behind a single pluggable runtime boundary.

---

## 1. Architecture & Design Decisions

### 1.1 Runtime Control Decision Record (`ORC-002`, `ORC-003`)

- **Decision**: All runtime operations are encapsulated behind the `RuntimeAdapter` interface in `apps/orchestrator/runtime-adapter.ts`. No other module in the repository may invoke Docker or OCI APIs directly.
- **Default Mode (`ORCHESTRATOR_MODE=serverless`)**: Uses `ServerlessRuntimeAdapter`, routing directly to `apps/lab-shop/serverless.ts` with zero-VPS in-memory per-tenant SQLite isolation while enforcing origin derivation, access tokens, quotas, and TTL reclamation.
- **Container Mode (`ORCHESTRATOR_MODE=container`)**: Uses `ContainerSpecRuntimeAdapter` backed by a `ContainerEngineDriver` (e.g., `dockerode` over a control-plane-only socket in container host deployments, or `InMemoryContainerEngineDriver` in CI/dry-run). Every Docker command is wrapped in `withTimeout()` (`ORC-009`) and every container spec is statically validated by `buildHardenedContainerSpec` + `auditContainerSpec` before execution.

### 1.2 Network Placement & Authentication (`ORC-004`, `ORC-005`, `ORC-006`)

- **Loopback / Control-Plane Only**: `apps/orchestrator/server.ts` defaults to `127.0.0.1:4010` and is attached exclusively to the `control-plane` Docker network (`deploy/isolation/docker-compose.isolated.yml`). Lab containers on `lab-isolated` have no route to Orchestrator.
- **Timing-Safe `X-Internal-Key`**: Every endpoint except `GET /healthz` and `GET /expired` requires a valid `X-Internal-Key` header verified via constant-time `safeEqual()` (`core/crypto.ts`). Key rotation is supported via `PREVIOUS_INTERNAL_API_KEYS`.

---

## 2. Lifecycle State Machine

```
queued ──▶ starting ──▶ running ──▶ stopping ──▶ stopped
  │           │            │           │
  │           ├──▶ error   ├──▶ error  └──▶ expired
  │           └──▶ expired └──▶ expired
  └──▶ stopped / expired / error
```

Terminal states (`stopped`, `expired`) are immutable. All transitions are validated via `canTransitionState()`, persisted atomically to `ORCHESTRATOR_STATE_FILE` (`ORC-007`), and pushed to Portal `POST /api/internal/instance-state` signed with `X-Internal-Key` + `X-Internal-Service: orchestrator` (`ORC-028`).

---

## 3. HTTP API Reference

| Method & Path                | Auth             | Description                                                                                                                            |
| ---------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /healthz`               | Public           | Liveness & mode summary (`mode`, `maintenance`, `running`, `queued`).                                                                  |
| `GET /expired`               | Public           | Clean dark-mode Expired Instance HTML page (`410 Gone`) with Portal launch CTA (`ORC-042`).                                            |
| `POST /instances`            | `X-Internal-Key` | Idempotent launch (`200` reused, `201` created, `202` queued, `503` queue full / maintenance). Alias: `POST /instances/launch`.        |
| `GET /instances`             | `X-Internal-Key` | List active instances (`?all=1` includes terminal records) (`ORC-044`).                                                                |
| `GET /instances/:id`         | `X-Internal-Key` | Inspect instance state, origin, TTL, and extension count.                                                                              |
| `POST /instances/:id/extend` | `X-Internal-Key` | Extend TTL up to `maxExtensions` AND `maxTotalTtlMs` (120m default) (`ORC-021`, `ORC-022`).                                            |
| `POST /instances/:id/reset`  | `X-Internal-Key` | Reset instance data/state cleanly while preserving origin & TTL.                                                                       |
| `DELETE /instances/:id`      | `X-Internal-Key` | Destroy container, sidecars, network, volume & dynamic route, then auto-promote next queued learner (`ORC-023`, `ORC-033`, `ORC-041`). |
| `POST /instances/stop-all`   | `X-Internal-Key` | Emergency admin kill switch: stops all active instances & clears queue immediately (`ORC-049`).                                        |
| `GET/POST /maintenance`      | `X-Internal-Key` | Enable/disable maintenance mode — blocks new launches while keeping active learners uninterrupted (`ORC-048`).                         |
| `DELETE /queue`              | `X-Internal-Key` | Remove learner from launch queue (`?uid=...&labId=...`) (`ORC-034`).                                                                   |
| `GET /metrics`               | `X-Internal-Key` | Live metrics (`running`, `queued`, `failureRate`, `avgProvisionMs`, `avgWaitMs`) and active threshold alerts (`ORC-045`..`ORC-047`).   |

---

## 4. Quotas, Fair Queueing & Automated Reaper

- **Per-User Concurrency (`ORC-035`)**: Default `maxPerUser=1`. Launching a second lab cleanly terminates the learner's prior instance and returns `replacedInstanceId` (or returns `409` if `evictOldestOnUserLimit=false`).
- **Global Capacity & FIFO + Aging Queue (`ORC-029`..`ORC-037`)**: Enforces `maxConcurrent` (default `20`) and `maxQueue` (default `50`). Wait time is estimated dynamically from rolling observed session durations (`QuotaQueueManager.getAverageDurationMs()`). Learners waiting beyond `agingThresholdMs` receive priority boosts to prevent starvation.
- **Automated TTL Reaper (`apps/orchestrator/reaper.ts`, `ORC-019`, `ORC-020`)**: Sweeps every 15 seconds (reclaiming expired or hung-starting instances well under 60s), prunes orphaned containers/networks/volumes/images (`ORC-024`..`ORC-027`), and promotes queued learners.

---

## 5. Operational Runbooks

### 5.1 Runbook: Lab Instance Fails to Launch (`ORC-050`)

Follow these diagnostic steps in order:

1. **Check Orchestrator Health & Metrics**:
   - `curl -s http://127.0.0.1:4010/healthz`
   - `curl -s -H "X-Internal-Key: $INTERNAL_API_KEY" http://127.0.0.1:4010/metrics`
   - Check `maintenance`, `failureRate`, `alerts`, and `queued`.
2. **Inspect Structured Logs (`ORC-008`)**:
   - Filter JSON logs for `event: "instance_start_failed"` with `uid` and `labId` (flags and secrets are automatically scrubbed).
3. **Check Common Failure Causes**:
   - `container_failed` with `timed out`: Increase readiness timeout or inspect Docker daemon responsiveness (see Runbook 5.2).
   - `ENOSPC: no space left on device`: Check host disk usage (`df -h`), verify rollback cleaned partial networks, and prune unused images (`docker image prune -f`).
   - `queue_full`: Inspect active load, check if stale queue entries are clearing, or scale `ORCHESTRATOR_MAX_CONCURRENT`.
   - `INV-7` / `INV-8` / `INV-9` `IsolationViolationError`: A `lab.yaml` or env config attempted to inject a forbidden secret, host mount, or invalid origin. Fix the offending manifest — never bypass isolation checks.
4. **Verify Recovery**: Launch a test instance for a smoke-test learner and verify `DELETE /instances/:id` returns clean `200`.

### 5.2 Runbook: Docker Daemon Unresponsive or Host Failure (`ORC-051`)

1. **Isolate Impact Immediately**:
   - Enable maintenance mode (`POST /maintenance {"enabled": true}`) so new launches receive a clean `503` without queuing behind a hung daemon.
2. **Diagnose Daemon State**:
   - Run `systemctl status docker` and `journalctl -u docker --since "15 minutes ago"`.
   - Check disk space (`df -h /var/lib/docker`) and inode usage (`df -i /var/lib/docker`).
   - Check bridge subnet exhaustion (`docker network ls | grep t2a_net_ | wc -l`).
3. **Recover Safely**:
   - Restart daemon: `systemctl restart docker`.
   - Restart orchestrator service: it automatically loads `ORCHESTRATOR_STATE_FILE` (`ORC-007`) and runs `reconcileOrphans()` (`ORC-024`..`ORC-027`) to prune any leaked containers, networks, and volumes while preserving healthy running instances.
   - If disk is exhausted, run `docker system prune --volumes -f` (only when `listRunning()` is empty or after `POST /instances/stop-all`).
4. **Re-open Traffic**:
   - Verify `npm run test` isolation & orchestrator checks pass, disable maintenance mode (`POST /maintenance {"enabled": false}`), and monitor `/metrics` for 10 minutes.
