# Try2AT Incident Response & Operational Runbook

Unified incident response procedures, severity classification, escalation paths, step-by-step operational playbooks, rollback steps, and blameless postmortem template (`OBS-038` – `OBS-050`).

---

## 1. Standard Runbook Structure (`OBS-038`)

Every Try2AT operational playbook follows four mandatory stages:

1. **Symptoms**: Observable alerts, HTTP status codes, or user-reported errors.
2. **Diagnosis**: Deterministic read-only commands to isolate root cause without mutating state.
3. **Mitigation & Recovery**: Safe ordered steps to restore service while preserving learner data.
4. **Verification & Prevention**: Health verification (`GET /api/healthz`, `npm run verify`) and follow-up action items.

---

## 2. Severity Levels, On-Call & Escalation (`OBS-049`)

| Severity       | Definition                                                                                    | Initial Ack SLA       | Update Cadence | Escalation                                                  |
| :------------- | :-------------------------------------------------------------------------------------------- | :-------------------- | :------------- | :---------------------------------------------------------- |
| **SEV-1 (P0)** | Suspected container escape, host compromise, secret leak, or total Portal outage during class | **15 min**            | Every 15 min   | Primary On-Call → Platform Lead + Security Lead immediately |
| **SEV-2 (P1)** | Lab launches failing (>10%), Portal 5xx > 2%, or auth broken                                  | **30 min**            | Every 30 min   | Primary On-Call → Secondary On-Call                         |
| **SEV-3 (P2)** | Single lab broken, queue backlog, VPS disk > 80%, or degraded latency                         | **2 hours**           | Every 2 hours  | Primary On-Call in `#try2at-ops-alerts`                     |
| **SEV-4 (P3)** | Minor UI defect, non-blocking warning, or budget forecast drift                               | **Next business day** | Daily          | Tracked in issue board                                      |

### On-Call Contact Roster (`OBS-049`)

- **Primary On-Call**: Weekly rotating Platform Engineer (pinned in `#try2at-ops-alerts` topic).
- **Secondary On-Call**: Backup Platform / Infra Engineer (escalate automatically if Primary does not acknowledge within SLA).
- **Security Incident Commander**: Designated Security Lead for `SEV-1` isolation, credential rotation, and breach notification.
- **Instructor Liaison**: Posts learner-facing status updates from Site control in the local admin console (`npm run admin`) when class sessions are impacted.

---

## 3. Incident Playbooks (`OBS-039` – `OBS-047`)

### 3.1 Portal Unreachable (`OBS-039`) {#portal-unreachable}

- **Symptoms**: `GET /api/healthz` fails/times out, 502/503 from Caddy or Firebase Hosting, `Try2ATPortalHighErrorRate` fires.
- **Diagnosis**:
  1. Check edge & service health: `curl -i https://<portal-domain>/api/healthz`
  2. Inspect Portal container / Cloud Run / Functions logs filtered by `level=error`.
  3. Check Firebase Status dashboard and Firestore quota / IAM errors.
  4. Verify TLS certificate and Caddy reverse proxy status (`systemctl status caddy`).
- **Mitigation**:
  1. If a bad release was just deployed, execute immediate **Rollback** (Section 4).
  2. If Portal process crashed or OOM'd, restart service (`docker compose -f deploy/docker-compose.prod.yml restart portal` or Cloud Run revision revert).
  3. If Firestore is unreachable, the local admin console cannot reach production either. Set `NEXT_PUBLIC_MAINTENANCE_NOTICE` on Vercel and redeploy the web until upstream recovers.
- **Verification**: Confirm `GET /api/healthz` returns `200` with `ok: true`, `labsLoaded > 0`, and 5xx rate returns to `< 0.1%`.

### 3.2 Lab Instance Fails to Launch (`OBS-040`) {#lab-launch-failure}

- **Symptoms**: Learners see `503 runtime_unavailable`, `Try2ATLabLaunchFailureSpike` or `Try2ATLabVerificationFailed` fires.
- **Diagnosis**:
  1. Query `GET /api/metrics?format=json` with `X-Internal-Key` and inspect `labs.launchFailuresByReason`.
  2. Inspect orchestrator logs by `traceId` (`event=launch_failed`).
  3. Check Docker daemon status, image availability, and free disk/RAM on lab VPS (`df -h`, `free -m`, `docker ps -a | head`).
  4. Run `npm run verify` against the failing lab ID in staging to separate code bugs from runtime exhaustion.
- **Mitigation**:
  1. If a single lab fails verification, remove/unpublish it from `data/health.json` so learners are not routed to a broken lab.
  2. If image pull or local registry failed, re-pull pinned image tags and restart orchestrator.
  3. If resource-starved, evict idle expired lab containers and adjust concurrency cap.
- **Verification**: Launch test instance as staff account, confirm `/healthz` returns `200`, and verify flag submission flow.

### 3.3 Orchestrator Queue Backlogged (`OBS-041`) {#queue-backlog}

- **Symptoms**: `Try2ATOrchestratorQueueBacklog` (`queue_depth > 15`) or `Try2ATVpsMemoryHigh` (`RAM > 85%`) fires; lab launch spin times exceed 30s.
- **Diagnosis**:
  1. Inspect `try2at_orchestrator_queue_depth` and `try2at_lab_active_instances` via `/api/metrics`.
  2. Check host memory/CPU (`free -m`, `docker stats --no-stream`).
  3. Identify stuck or zombie containers older than configured TTL (`docker ps --format "{{.ID}} {{.RunningFor}} {{.Names}}"`).
- **Mitigation**:
  1. Trigger immediate idle-instance reaper sweep for expired TTL containers.
  2. Temporarily lower default lab TTL or enforce per-user single-active-instance cap.
  3. If legitimate cohort burst exceeds VPS capacity, scale vertically or enable burst worker node.
- **Verification**: Queue depth returns to `< 3`, RAM falls below `75%`, and P95 launch latency drops below 10s.

### 3.4 VPS Disk Full (`OBS-042`)

- Follow [DISK-FULL.md](DISK-FULL.md): inspect `/var/lib/docker`, prune dangling/unused container images (`docker image prune -f`), verify Docker log rotation caps, and purge orphaned `/tmp/lab-data` volumes.

### 3.5 Data Restore from Backup (`OBS-043`)

- Follow [BACKUP-RESTORE.md](BACKUP-RESTORE.md): decrypt off-site encrypted Firestore export using separate KMS/offline key, restore into staging verification project first, validate schema via `core/store-codec.ts`, then cut over.

### 3.6 Suspected Secret Leak (`OBS-044`)

- Follow [SECRET-LEAK.md](SECRET-LEAK.md): **rotate first, clean up second** — mint new `MASTER_SECRET` / `INTERNAL_API_KEY` / service account keys, activate dual-key grace window (`PREVIOUS_MASTER_SECRETS` / `PREVIOUS_INTERNAL_API_KEYS`) if zero-downtime needed or immediately revoke compromised keys, invalidate sessions, and audit `audit_logs`.

### 3.7 Suspected Container Compromise or Escape (`OBS-045`) {#container-compromise}

- **Severity**: **SEV-1 (P0)** — highest priority.
- **Symptoms**: `Try2ATContainerSecurityAnomaly` fires, unexpected outbound traffic from `lab-isolated` network, seccomp/AppArmor violation in kernel `dmesg`, or unauthorized process inside lab container.
- **Diagnosis**:
  1. **Do NOT delete the container immediately** if forensic capture is safe — pause it first: `docker pause <container_id>`.
  2. Capture metadata & logs: `docker inspect <container_id>`, `docker logs <container_id>`, `docker top <container_id>`, and host `dmesg | grep -i -E "seccomp|apparmor|audit"`.
  3. Check network connections (`ss -tunap`) to verify whether egress isolation held.
- **Mitigation**:
  1. Kill and remove the compromised container (`docker rm -f <container_id>`).
  2. Disable the affected lab immediately so no new instances spawn.
  3. Verify host integrity (see Section 3.8); rotate the affected lab's `LAB_KEY_VERSIONS` (`FLG-044`).
  4. Patch the isolation profile or lab code, re-run isolation probe (`deploy/isolation/Dockerfile.probe`) and `npm run verify`.

### 3.8 Suspected Host VPS Compromise (`OBS-046`)

- **Severity**: **SEV-1 (P0)**.
- **Symptoms**: Unauthorized SSH login, unexpected root process, modified systemd units/Caddyfile, or confirmed container escape onto host OS.
- **Mitigation (Containment First)**:
  1. **Isolate host**: Restrict VPS firewall/security group to deny all egress and non-forensic ingress immediately.
  2. **Revoke all secrets on that host**: Rotate `INTERNAL_API_KEY`, lab secrets, VPS SSH keys, and any monitoring push tokens (never assume Portal `MASTER_SECRET` is safe if co-located; rotate per [SECRET-LEAK.md](SECRET-LEAK.md)).
  3. **Snapshot disk** for offline forensic analysis before wiping.
  4. **Rebuild clean**: Provision a brand-new hardened VPS from scratch using [DEPLOYMENT.md](DEPLOYMENT.md) — **never attempt to clean and reuse a compromised host**.
  5. Assess learner data impact and initiate breach notification workflow (`SECURITY.md`) if any PII was exposed.

### 3.9 Full Infrastructure Rebuild (`OBS-047`)

- Follow [DEPLOYMENT.md](DEPLOYMENT.md) end-to-end (Firebase project rules/indexes/functions + Cloud Run / VPS Caddy + hardened Docker containers + restore Firestore from [BACKUP-RESTORE.md](BACKUP-RESTORE.md)) and time the full drill against the 60-minute RTO target.

---

## 4. Rollback Procedure

1. **Firebase Hosting / Cloud Functions / Cloud Run**:
   - Cloud Run: Route 100% traffic back to the last known healthy revision (`gcloud run services update-traffic try2at-portal --to-revisions=<PREV_REV>=100`).
   - Firebase Hosting: `firebase hosting:rollback --non-interactive`.
2. **Docker Compose VPS**:
   - Check out previous immutable release tag (`git checkout <prev-tag>`), re-run `docker compose -f deploy/docker-compose.prod.yml up -d --no-build`, and confirm `GET /api/healthz` + `GET /api/version` report the rolled-back commit SHA.
3. **Database Schema**: All Firestore migrations in `core/migrations.ts` are backward-compatible expand-and-contract changes so code rollbacks never require destructive schema downgrades.

---

## 5. Blameless Postmortem Template (`OBS-050`)

Complete within 48 hours of resolving any `SEV-1` or `SEV-2` incident. Focus strictly on systems, controls, and processes — never individual blame.

```markdown
# Incident Postmortem: [INC-YYYY-NNN] <Short Descriptive Title>

- **Date / Duration**: YYYY-MM-DD HH:MM UTC – HH:MM UTC (Total: XX min)
- **Severity**: SEV-1 / SEV-2 / SEV-3
- **Affected Components**: Portal / Web / Orchestrator / Lab `<id>` / Firebase
- **Detection Source**: Alert `<AlertName>` / Learner Report / Synthetic Probe

## 1. Summary & Learner Impact

Concise description of what happened, how many learners/sessions were impacted, and whether any data or credentials were exposed.

## 2. Timeline (UTC)

- `HH:MM` — Triggering event occurred
- `HH:MM` — Alert fired / incident detected
- `HH:MM` — Triage started and root cause isolated
- `HH:MM` — Mitigation / rollback applied
- `HH:MM` — Full recovery verified via `/api/healthz` and `/api/metrics`

## 3. Root Cause & Contributing Factors

- **Direct Cause**: Technical explanation of the failure mode.
- **Why Detection/Prevention Missed It**: Gaps in tests, monitoring, limits, or runbooks.

## 4. What Went Well / What Needs Improvement

- **Went well**: Fast rollback, clean trace correlation, zero secret leakage in logs.
- **Needs improvement**: Alert threshold delay, missing automated check.

## 5. Action Items (Prevention)

| ID   | Action                                         | Category (Code/Test/Alert/Runbook) | Target Date | Status |
| :--- | :--------------------------------------------- | :--------------------------------- | :---------- | :----- |
| AI-1 | Add regression test covering failure condition | Test                               | YYYY-MM-DD  | Open   |
| AI-2 | Adjust alert threshold / add metric            | Observability                      | YYYY-MM-DD  | Open   |
```
