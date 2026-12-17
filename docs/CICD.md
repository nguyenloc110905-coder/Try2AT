# Try2AT CI/CD Pipelines & Release Promotion (`CID-001`..`CID-045`)

## 1. Workflow Suite Overview (`.github/workflows/`)

| Workflow                | Trigger                                                                                                | Purpose                                                                                                                                                                                                                                                          | Secrets Required                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `ci.yml`                | `push` (`main`), `pull_request` (`main`)                                                               | Parallel PR quality gate: path detection, `typecheck`, `lint`, `format:check`, `lab validate/lint`, `preflight`, `check:flags`, license & isolation gates, `npm test`, 4-stage `verify` (JSON report artifact), `web:build`, `e2e`, and Firestore emulator suite | None (fork-safe)                                    |
| `deploy-staging.yml`    | `push` (`main`), same-repo `pull_request`, `workflow_dispatch`                                         | Pre-deploy verification gate → PR Hosting preview channels (auto-deleted on close) & full staging deploy (`firestore:rules`, `firestore:indexes`, `storage`, `functions`, `hosting`)                                                                             | Staging WIF or `FIREBASE_TOKEN` (same-repo only)    |
| `deploy-production.yml` | Tag `v*`, `workflow_dispatch`                                                                          | Full `verify-release-gate` → manual `production` environment approval → production deploy → `/api/healthz` & `/api/version` smoke check → instant rollback instructions on failure                                                                               | Production WIF or `FIREBASE_TOKEN` (approval-gated) |
| `nightly-verify.yml`    | Daily `02:00 UTC` (`cron`), `workflow_dispatch`                                                        | Full 4-stage lab verification + `npm audit --audit-level=high` + 30-day health artifact publishing + guaranteed cleanup                                                                                                                                          | None                                                |
| `verify.yml`            | `pull_request`, `workflow_dispatch`                                                                    | Consolidated `verify` status check referenced by branch protection rules (includes Firestore emulator & E2E)                                                                                                                                                     | None                                                |
| `security-audit.yml`    | Weekly Monday `04:00 UTC`, PRs touching `deploy/`, `package*.json`, `Dockerfile`, `apps/orchestrator/` | Container isolation tests, `check:flags`, `preflight`, and `npm audit --audit-level=high`                                                                                                                                                                        | None                                                |

---

## 2. Security & Quality Gates Enforced Automatically

- **Node 24 + Dependency Caching (`CID-001`, `CID-002`):** Every workflow pins `node-version: 24` with `cache: 'npm'` and executes `npm ci`.
- **Minimal Token Permissions:** Every workflow declares explicit top-level `permissions:` (`contents: read` by default; `id-token: write` only in deployment workflows for Workload Identity Federation).
- **Zero Hardcoded Secrets & Flag Hygiene (`CID-010`..`CID-015`):**
  - `npm run check:flags` scans client sources, built `.next/static` bundles, Dockerfiles, `.dockerignore`, Compose files, lab seeds, and the full repository for `MASTER_SECRET`, `LAB_SECRET`, `flagFor`, or `FLAG{...}` literals.
  - `npm run preflight` & `apps/orchestrator/isolation.test.ts` fail CI if any `docker.sock` mount, root Dockerfile user, or embedded private key appears.
- **Content & Contract Gates (`CID-019`..`CID-025`):** `npm test` and `cli/lab.ts validate --all` / `lint` verify `VULN(...)` markers, 4-level `hints.md` (with zero payloads in L3), `lab.yaml` schemas, paired `verify.intended.ts` / `verify.negative.ts`, WCAG theme contrast, and OpenAPI contract specs.
- **Ephemeral Cleanup (`CID-027`, `CID-028`):** Lab verifier and E2E jobs run in disposable runners with synthetic non-production secrets and execute `if: always()` cleanup steps.
- **Path Filtering (`CID-008`):** Docs-only PRs skip heavy `web:build`, `verify-labs`, and emulator jobs while still executing `static-quality` and `security-gates`.

---

## 3. Fork Pull Request Security Model (`CID-041`..`CID-044`)

1. External fork PRs run `ci.yml` and `verify.yml` with **zero repository secrets** and explicit per-job `timeout-minutes` bounds (`15–25 min`) plus `concurrency` cancellation to protect CI quota.
2. `deploy-staging.yml` strictly guards all secret-bearing steps (`pr-preview`, `pr-preview-cleanup`, `deploy-staging`) with `github.event.pull_request.head.repo.full_name == github.repository`, ensuring untrusted fork code can never read `FIREBASE_TOKEN` or GCP Workload Identity tokens.
3. Contributors can validate new labs locally via `npm run verify` and `npm run e2e` without needing VPS or Firebase project credentials (`CID-043`).

---

## 4. Required GitHub Secrets & Environment Variables

Configure under **Repository Settings → Environments (`staging`, `production`)**:

- **Preferred (Keyless Workload Identity Federation):**
  - Environment variables: `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_STAGING_SERVICE_ACCOUNT` (staging), `GCP_PROD_SERVICE_ACCOUNT` (production), `PROD_PORTAL_URL`.
- **Fallback (CLI Token):**
  - Environment secret: `FIREBASE_TOKEN` (scoped per environment, rotated quarterly).
- **Never commit** `.env`, service account JSON files, or API keys to Git.

---

## 5. Branch Protection & Release Promotion Flow

1. Protect `main` with required status checks (`static-quality`, `security-gates`, `unit-tests`, `verify-labs`, `web-build-and-e2e`, `verify`) and minimum 1–2 code owner approvals (see [BRANCH-PROTECTION.md](BRANCH-PROTECTION.md)).
2. Merging to `main` triggers `deploy-staging.yml` → automatically builds and deploys to `try2at-staging`.
3. Cutting a semver tag (`v1.x.y`) triggers `deploy-production.yml` → runs full `verify-release-gate` → pauses for manual approval on the `production` environment → deploys to `try2at-prod` → verifies `/api/healthz` & `/api/version`.
4. If production verification fails, execute the one-command rollback (`npx -y firebase-tools@latest hosting:rollback --project prod --non-interactive`).

---

## 6. Self-Hosted Runner Decision (`CID-045`)

**Decision:** Continue using **GitHub-hosted ephemeral Ubuntu runners** rather than self-hosted VPS runners.

- **Rationale:** GitHub-hosted VMs provide clean per-job isolation, zero host maintenance, and safe execution of public/fork pull requests. Self-hosted runners introduce persistent-host compromise risk if exposed to untrusted PRs. Re-evaluate only if monthly CI minutes exceed the GitHub plan quota, and if adopted, restrict self-hosted runners strictly to private post-merge jobs behind ephemeral VM snapshots.
