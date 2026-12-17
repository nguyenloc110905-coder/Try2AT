# Try2AT Deployment & Recovery Runbook

## 1. Pre-Deployment Verification (Required Before Any Release)

Run the full verification and preflight suite locally or confirm green CI on the target commit:

```bash
npm run typecheck
npm test
npm run check:flags
npm run preflight
npm run verify
npm run web:build
```

For production environment variable validation:

```bash
NODE_ENV=production npx tsx deploy/scripts/preflight-check.ts --strict-env
```

---

## 2. Primary Deployment: Zero-VPS Firebase Stack (Staging & Production)

### 2.1 Staging Deploy (`try2at-staging`)

Automated on every push to `main` via `.github/workflows/deploy-staging.yml`. Manual execution:

```bash
npm run web:build
npm --prefix functions ci
npm --prefix functions run build
npx -y firebase-tools@latest deploy \
  --project staging \
  --only firestore:rules,firestore:indexes,storage,functions,hosting \
  --non-interactive
```

### 2.2 Production Release (`try2at-prod`)

1. Tag a verified commit on `main`:
   ```bash
   git tag v1.x.y
   git push origin v1.x.y
   ```
2. `.github/workflows/deploy-production.yml` runs the full `verify-release-gate` job (`typecheck`, `check:flags`, `preflight`, `test`, `verify`, `web:build`).
3. Approve the `production` environment gate in GitHub Actions.
4. Confirm post-deploy smoke checks pass:
   ```bash
   curl -fsS https://academy.try2at.dev/api/healthz
   curl -fsS https://academy.try2at.dev/api/version
   ```
   Verify `ok: true` and that `commit` matches the deployed Git SHA.

### 2.3 Optional Cloud Run Deploy (`deploy/cloud-run/`)

If deploying Portal API & Lab Hub on Google Cloud Run:

```bash
gcloud run services replace deploy/cloud-run/service-portal.yaml --region us-central1
gcloud run services replace deploy/cloud-run/service-lab-hub.yaml --region us-central1
```

---

## 3. One-Command Rollback Procedures (`INF-016`, `CID-039`)

### 3.1 Firebase Hosting Instant Rollback

```bash
npx -y firebase-tools@latest hosting:rollback --project prod --non-interactive
```

### 3.2 Cloud Run Revision Traffic Rollback

```bash
gcloud run services update-traffic try2at-portal-api \
  --region us-central1 \
  --to-revisions <PREVIOUS_HEALTHY_REVISION>=100
```

### 3.3 Hybrid VPS Compose Rollback

```bash
IMAGE_TAG=<PREVIOUS_SHA> ENV_FILE=../.env.production \
  docker compose -f deploy/docker-compose.prod.yml up -d --no-build
```

After any rollback, re-verify `/api/healthz` and `/api/version`, and record the incident root cause.

---

## 4. Hybrid VPS Rebuild-From-Scratch Runbook (`INF-047`, `INF-048`)

**Target Recovery Time:** `< 60 minutes` on a fresh Ubuntu 24.04 LTS (4 GB RAM, 2 vCPU, 40 GB SSD) host.

1. **Base Hardening (10 min):**
   - Create non-root operator `try2at`, install SSH public keys, disable password & root SSH (`PermitRootLogin no`, `PasswordAuthentication no`), bind SSH to port `2222`, enable `fail2ban`, `unattended-upgrades`, and `chrony` (`UTC`).
   - Enable `ufw` allowing only `80/tcp`, `443/tcp`, and `2222/tcp` from operator CIDR; load `deploy/isolation/nftables-lab-egress.conf`.
2. **Docker Runtime Setup (10 min):**
   - Install Docker Engine & Compose plugin; add `try2at` to `docker` group.
   - Configure `/etc/docker/daemon.json` with `"log-driver": "json-file"`, `"max-size": "10m"`, `"max-file": "5"`.
3. **Repository & Secrets Provisioning (15 min):**
   - Clone repository at the target release tag into `/opt/try2at/current`.
   - Populate `/etc/try2at/production.env` (`chmod 0600`, owned by `try2at`) from the secure vault (`MASTER_SECRET`, `INTERNAL_API_KEY`, `LAB_SECRETS_JSON`, `DNS_API_TOKEN`, `FIREBASE_PROJECT_ID`).
   - Run `NODE_ENV=production npx tsx deploy/scripts/preflight-check.ts --strict-env`.
4. **Start Hardened Stack & Verify (15 min):**
   ```bash
   cd /opt/try2at/current
   ENV_FILE=/etc/try2at/production.env docker compose -f deploy/docker-compose.prod.yml up -d --build
   docker compose -f deploy/docker-compose.prod.yml ps
   ```
   - Verify all 4 containers (`portal`, `orchestrator`, `lab-hub`, `caddy`) report `healthy`.
   - Verify TLS wildcard certificate on `https://hub.<LABS_DOMAIN>/healthz` and portal on `https://<PORTAL_DOMAIN>/api/healthz`.
   - Verify cross-origin isolation: cookie set on `https://a.<LABS_DOMAIN>` is unreadable on `https://b.<LABS_DOMAIN>` and `https://<PORTAL_DOMAIN>`.
5. **Restore Drill Notes (`INF-048`):**
   - Rehearse this runbook on a disposable staging VM before each major milestone and patch any command drift immediately.

---

## 5. Post-Deploy Incident Checks

- **Health endpoint degraded:** Inspect Cloud Functions / Cloud Run / `docker compose logs portal` and check Firestore connectivity.
- **Missing Firestore index error:** Run `npx -y firebase-tools@latest deploy --project prod --only firestore:indexes --non-interactive`.
- **Suspected secret exposure:** Follow [SECRET-LEAK.md](SECRET-LEAK.md) immediately.
