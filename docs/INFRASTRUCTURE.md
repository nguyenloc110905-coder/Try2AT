# Try2AT Production Infrastructure & Operations Architecture

This document defines the production infrastructure blueprint for **Try2AT Web Security Academy**, supporting two turnkey deployment topologies:

1. **Primary Topology — Zero-VPS Serverless (Recommended):** Firebase Hosting / App Hosting (Next.js SSR) + Cloud Functions v2 (`portalApi`, `labHub`) + Cloud Firestore + Firebase Auth + Cloud Storage, with optional Google Cloud Run manifests (`deploy/cloud-run/service-portal.yaml`, `deploy/cloud-run/service-lab-hub.yaml`).
2. **Optional Hybrid Topology — Self-Hosted Lab Node (VPS + Caddy):** Hardened Linux VPS running Caddy (DNS-01 wildcard TLS + origin isolation), Portal, Orchestrator, and isolated Lab containers via `deploy/docker-compose.prod.yml` and `deploy/Caddyfile.production`.

---

## 1. Firebase Multi-Environment Separation (`INF-001`..`INF-010`)

### Project Aliases (`.firebaserc`)

All environments use completely isolated Firebase projects and Firestore databases—never shared:

| Alias     | Project ID       | Purpose                                            | Auth & Rules                                    |
| --------- | ---------------- | -------------------------------------------------- | ----------------------------------------------- |
| `default` | `demo-try2at`    | Local Firebase Emulator Suite (`npm run emulator`) | Synthetic demo seed data                        |
| `dev`     | `try2at-dev`     | Shared developer sandbox                           | Separate dev service account                    |
| `staging` | `try2at-staging` | Automated `main` & PR preview channels             | Separate staging service account                |
| `prod`    | `try2at-prod`    | Live learner academy                               | Separate prod service account + manual approval |

Switch environments using a single CLI flag without editing config files:

```bash
npx -y firebase-tools@latest use staging
npx -y firebase-tools@latest deploy --project prod --only firestore:rules,firestore:indexes,storage
```

### Firestore Region Decision (`INF-003`)

- **Primary Firestore & Storage Region:** `asia-southeast1` (Singapore) for Southeast Asia / Vietnam learner cohorts (lowest p95 RTT, immutable after database creation).
- **Cloud Functions / Hosting Rewrite Region:** Match `firebase.json` (`us-central1` default template; override to `asia-southeast1` when provisioning regional production functions so Firestore round-trips stay single-region).

### Least-Privilege Service Accounts (`INF-004`..`INF-006`)

- Each environment (`dev`, `staging`, `prod`) uses a dedicated IAM service account; keys are never shared across environments and never committed or baked into container images (`.dockerignore` excludes `.env*` and `*.json` key files).
- **Portal API SA (`try2at-portal-sa`):** `roles/datastore.user`, `roles/firebaseauth.admin`, `roles/storage.objectAdmin` (scoped to certificates/avatars bucket), `roles/secretmanager.secretAccessor` (scoped to `MASTER_SECRET`, `INTERNAL_API_KEY`).
- **Lab Hub SA (`try2at-lab-hub-sa`):** `roles/secretmanager.secretAccessor` scoped strictly to `LAB_SECRETS_JSON` only—zero Firestore, zero Auth, zero `MASTER_SECRET` access.
- Credentials are injected exclusively via Workload Identity Federation (Cloud Run / GitHub Actions) or environment variables (`FIREBASE_SERVICE_ACCOUNT_JSON` / `GOOGLE_APPLICATION_CREDENTIALS`).

### Dev-to-Prod Guardrail (`INF-010`)

- `apps/portal/config.ts` (`assertSafeEnvironment`) and `deploy/scripts/preflight-check.ts` refuse startup whenever `NODE_ENV !== 'production'` and `FIREBASE_PROJECT_ID` targets a production project (`*-prod`, `*-production`, or `PROD_FIREBASE_PROJECT_ID`) without the local emulator active.

---

## 2. Domain, DNS & Origin Isolation (`INF-011`..`INF-012`, `INF-031`..`INF-040`)

- **Organization Ownership:** Domains are registered under the organization registrar account (never a personal account).
- **Strict Origin Separation (Invariant 9):**
  - **Portal Domain:** `academy.try2at.dev` (Firebase Hosting custom domain or Caddy edge). Session cookies are `HttpOnly; Secure; SameSite=Lax` and host-only (`academy.try2at.dev`).
  - **Lab Sandbox Domain:** `*.labs.try2at-sandbox.dev` — a completely separate eTLD+1 domain (not a subdomain of the portal) so browser cookies, `localStorage`, and `document.domain` can never cross between portal and labs.
- **Wildcard DNS & Automated TLS:**
  - `A / AAAA` record `*.labs.try2at-sandbox.dev` → Hybrid VPS IP (or Cloud Run domain mapping).
  - Wildcard TLS certificate provisioned automatically via Caddy ACME **DNS-01** challenge (`deploy/Caddyfile.production`), using a scoped DNS-edit token (`DNS_API_TOKEN`) stored only on the edge proxy.
- **Proxy Security Headers & Rate Limiting (`INF-038`, `INF-039`):**
  - Enforced uniformly at edge (`firebase.json` hosting headers & `deploy/Caddyfile.production`): `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin` (on labs), and server banner stripping (`-Server`).
  - Request body size cap (`2MB`) and edge timeouts mitigate slowloris and payload floods before traffic hits application containers.

---

## 3. Hybrid Self-Hosted VPS Hardening & Compose Stack (`INF-020`..`INF-030`, `INF-041`..`INF-046`)

When operating an optional self-hosted VPS node (baseline: 2 vCPU, 4 GB RAM, 40 GB SSD, Ubuntu 24.04 LTS):

1. **OS & Access Hardening:**
   - Dedicated non-root operator user (`try2at`) with `sudo` elevation; root SSH login disabled (`PermitRootLogin no`).
   - SSH key-only authentication (`PasswordAuthentication no`), custom SSH port (`2222`) restricted to operator CIDR allowlist, and `fail2ban` protecting SSH (`bantime = 1h`, `maxretry = 5`).
   - Default-deny host firewall (`ufw default deny incoming; ufw allow 80/tcp; ufw allow 443/tcp; ufw allow from <ADMIN_CIDR> to any port 2222/tcp`) combined with `deploy/isolation/nftables-lab-egress.conf` blocking container egress to RFC1918 and `169.254.169.254`.
   - Unattended security updates (`unattended-upgrades`), NTP time sync (`chrony` + `timedatectl set-timezone UTC`), and `logrotate` for `/var/log/caddy/*.log` & system logs.
2. **Container Runtime & Compose (`deploy/docker-compose.prod.yml`):**
   - Docker daemon & service-level JSON log caps (`max-size: 10m`, `max-file: 5`).
   - Three isolated Docker networks: `edge` (ingress), `control-plane` (`internal: true`, portal ↔ orchestrator only), and `lab-isolated` (`internal: true`, `enable_icc: false`, zero internet egress).
   - Every service sets `restart: unless-stopped`, a real HTTP `healthcheck`, `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges:true`, and bounded CPU/memory/PID quotas.
   - Zero `/var/run/docker.sock` mounts anywhere in the repository.
   - Systemd fallback unit provided in `deploy/systemd/try2at-orchestrator.service` running strictly under non-root `User=try2at`.

---

## 4. Secret Inventory & Rotation Policy (`INF-052`..`INF-057`)

### Secret Inventory Table

| Secret                          | Generation / Strength                                     | Storage Location                                                        | Access Scope                      | Rotation Cadence                                                         |
| ------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------ |
| `MASTER_SECRET`                 | `openssl rand -hex 32` (256-bit CSPRNG)                   | GCP Secret Manager + encrypted offline break-glass vault (2 custodians) | Portal API / Cloud Functions only | Annual or on suspected leak (use `PREVIOUS_MASTER_SECRETS` grace window) |
| `LAB_SECRETS_JSON`              | Derived via `HMAC-SHA256(MASTER_SECRET, labId[:version])` | GCP Secret Manager                                                      | Lab Hub / per-lab containers      | Per-lab via `LAB_KEY_VERSIONS` (`<labId>:v2`)                            |
| `INTERNAL_API_KEY`              | `openssl rand -hex 32`                                    | GCP Secret Manager                                                      | Portal ↔ Orchestrator only        | Quarterly (supports `PREVIOUS_INTERNAL_API_KEYS` dual-key rollover)      |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | GCP IAM key (prefer WIF keyless auth)                     | GitHub Environment Secrets / Secret Manager                             | CI deploy / Non-GCP Portal        | 90 days (or eliminated via WIF)                                          |
| `DNS_API_TOKEN`                 | Scoped DNS-zone edit token                                | Edge Caddy env file (`/etc/try2at/caddy.env`, `0600`)                   | Caddy reverse proxy only          | 90 days                                                                  |

> **Rotation Impact Note (`INF-055`):** Rotating `MASTER_SECRET` without preserving the prior key in `PREVIOUS_MASTER_SECRETS` invalidates unsubmitted flags generated before rotation. Always run a 7-day dual-key grace window (`MASTER_SECRET=<new>`, `PREVIOUS_MASTER_SECRETS=<old>`) before retiring the old key. See [docs/runbooks/SECRET-LEAK.md](runbooks/SECRET-LEAK.md).

### Personnel Access & Offboarding (`INF-056`, `INF-057`)

- Every maintainer uses an individual GitHub, GCP/Firebase IAM, and SSH keypair (never shared credentials).
- **Offboarding Checklist (execute within 4 hours of departure):**
  1. Revoke GitHub organization/repo access and rotate any shared deploy webhooks.
  2. Remove IAM roles in `try2at-dev`, `try2at-staging`, and `try2at-prod` Firebase/GCP projects.
  3. Remove operator SSH public key from `/home/<user>/.ssh/authorized_keys` and lock OS account on any VPS nodes.
  4. Remove domain registrar / DNS panel access and rotate `DNS_API_TOKEN`.
  5. Rotate `INTERNAL_API_KEY` and audit GCP Cloud Audit Logs & `audit_logs` collection.

---

## 5. Backups, Monitoring & Cost Guardrails (`INF-049`..`INF-051`, `INF-058`..`INF-064`)

### Daily Off-Project Firestore Backups (`INF-049`..`INF-051`)

- Automated daily export (`03:00 UTC`) via Cloud Scheduler → `gcloud firestore export gs://try2at-backups-offsite/$(date +%F)`.
- Target bucket resides in a **separate GCP backup project** with bucket retention lock (`30 days`) so compromise or deletion of `try2at-prod` cannot erase backups.
- Quarterly restore drills import the latest export into `try2at-dev` and record recovery duration (target RTO < 30 min). See [docs/runbooks/BACKUP-RESTORE.md](runbooks/BACKUP-RESTORE.md).

### Cost Guardrails & Monthly Ledger (`INF-058`, `INF-059`, `INF-064`)

- **GCP Billing Budgets:** Alerts at 50%, 80%, 100% of monthly budget (`$25/mo` initial Spark/Blaze tier) routed to ops email & Slack/webhook.
- **Hard Resource Caps:** `apphosting.yaml` caps `maxInstances: 10`; Cloud Run manifests cap `minScale: 0`, `maxScale: 10` (portal) / `20` (lab-hub); Firestore rate-limit docs auto-expire via TTL (`firestore.indexes.json`).
- **Monthly Actual Cost Ledger:** Recorded on the 1st of each month comparing Firestore reads/writes, Functions invocations, Cloud Run vCPU-seconds, Storage egress, and optional VPS cost against budget.

### Resource Telemetry & Alerting (`INF-060`..`INF-063`)

- Track host CPU, RAM, disk usage, and active container count over a 7-day rolling window (Cloud Monitoring for serverless; Node Exporter / cAdvisor / Grafana or Netdata for optional VPS).
- **Alert Thresholds:**
  - Disk utilization `>= 80%` warning / `>= 90%` critical (runbook: [docs/runbooks/DISK-FULL.md](runbooks/DISK-FULL.md)).
  - Memory utilization `>= 85%` sustained 5m → alert & recycle idle lab instances.
  - `/api/healthz` non-200 for 2 consecutive probes → critical alert.

---

## 6. Ephemeral CI Environments & Runner Decision (`INF-065`..`INF-070`)

- **Ephemeral Verification (`INF-065`..`INF-068`):** CI workflows run every lab verifier and emulator integration test inside fresh GitHub-hosted Ubuntu VMs using synthetic non-production secrets (`ci-ephemeral-*`) and always execute `if: always()` teardown steps. Production credentials are never injected into test or PR jobs.
- **Self-Hosted Runner Decision (`INF-069`):** Remain on **GitHub-hosted ephemeral runners** until monthly CI usage approaches the free-tier ceiling. Self-hosted VPS runners carry persistent-host & fork-PR escape risk and must NEVER run untrusted fork pull requests.
- **Stage-Gate Infrastructure Checklist (`INF-070`):** Run `npm run preflight` (and `tsx deploy/scripts/preflight-check.ts --strict-env` in staging/prod) before every release promotion.
