# Try2AT Web Security Academy — QA Strategy, Regression Matrix & Release Readiness Guide

This document defines the commercial-grade Quality Assurance architecture, testing conventions, coverage thresholds, load/performance budgets, accessibility & security verification procedures, flaky-test governance, contributor test guide, and the 12-invariant traceability matrix for the Try2AT platform.

---

## 1. Test Framework, Workspace Execution & Conventions (`QAT-001`–`QAT-006`)

### 1.1 Runtime & Runner

- **Test Runner**: Native Node.js Test Runner (`node:test` + `node:assert/strict`) executed via `tsx --test` from the workspace root.
- **Parallel Execution**: `node:test` executes test files in parallel across worker processes while maintaining strict per-test state isolation (`MemoryStore`, `:memory:` SQLite, ephemeral `127.0.0.1:0` ports, and per-run temp directories).
- **Readable Diagnostics**: Failures emit structured TAP/spec output with exact file path, line number, assertion diff, and test title.

### 1.2 Naming & Organization Rules (`QAT-002`)

| Test Category                | File Location & Naming Pattern                              | Scope                                                                                               |
| ---------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Core Unit Tests              | `core/<module>.test.ts`                                     | Pure logic: HMAC crypto, flags, hints, parser, spec, store codecs                                   |
| CLI & Tooling Tests          | `cli/<tool>.test.ts`                                        | CLI generators, linters, uniqueness checks, role helpers                                            |
| Portal Integration Tests     | `apps/portal/<domain>.test.ts`                              | Express routes, RBAC, invites, hints, anti-cheat, internal APIs, analytics                          |
| Multi-Service E2E Suites     | `apps/portal/e2e-journey.test.ts`, `cli/e2e-portal.ts`      | Live Portal + live VPS-less Serverless Lab Hub end-to-end user journeys                             |
| Concurrency & Resilience     | `apps/portal/resilience.test.ts`                            | Parallel flag submits, rate limits, multi-tenant isolation under load, malformed/oversized payloads |
| Lab Runtime & Isolation      | `apps/lab-shop/**/*.test.ts`, `apps/orchestrator/*.test.ts` | Per-tenant SQLite isolation, themes, modules, serverless hub, container hardening                   |
| 4-Stage Lab Verifiers        | `labs/<lab-id>/verify.intended.ts` & `verify.negative.ts`   | Per-lab exploitability, non-bypassability, and cross-tenant isolation                               |
| UX & Accessibility Checks    | `apps/web/ux-design.test.ts`                                | Design tokens, WCAG contrast/keyboard/ARIA invariants, responsive layout assertions                 |
| Load & Performance Benchmark | `cli/load-bench.ts` (`npm run bench`)                       | Concurrent throughput (`req/s`), `p50`/`p95`/`p99` ms latency, 0% error-rate budgets                |

### 1.3 Fixtures & Per-Test Cleanup (`QAT-003`–`QAT-004`)

- Use `core/test-fixtures.ts` (`makeUser`, `makeLabSpec`, `makeProgress`, `seedFixtureStore`) for one-line deterministic fixture creation (`core/test-fixtures.test.ts`).
- **Order Independence Invariant**: Every test creates its own isolated `MemoryStore` (or isolated Firebase Emulator namespace / `:memory:` SQLite tenant cache), binds ephemeral loopback ports (`127.0.0.1:0`), and closes all HTTP servers, child processes, and temporary files in `finally` blocks so test execution order never alters results.

### 1.4 Primary Verification Commands

```powershell
npm.cmd run typecheck        # Strict TypeScript checks across workspace + apps/web
npm.cmd test                 # Full unit, integration, multi-service E2E, resilience & isolation suite
npm.cmd run test:coverage    # Experimental V8 line/branch coverage report for core & portal
npm.cmd run verify           # 4-stage live verifier across all labs (lint, intended, negative, cross-tenant)
npm.cmd run check:flags      # Static & runtime flag security audit (no hardcoded flags/secrets)
npm.cmd run check:security   # Security headers, secret redaction & static invariant checks
npm.cmd run bench            # Concurrent Portal + VPS-less Lab Hub load/performance benchmark
npm.cmd run test:firestore   # Firebase Emulator Suite integration & Firestore rules verification
npm.cmd run e2e              # Standalone multi-process Portal <-> Lab Shop smoke runner
```

---

## 2. Coverage Strategy & Core-Only Thresholds (`QAT-007`–`QAT-008`)

We enforce strict coverage thresholds **only** on security-critical core modules rather than an arbitrary repo-wide percentage that encourages brittle boilerplate tests:

| Critical Domain                 | Files Covered                                            | Minimum Line Coverage | Minimum Branch Coverage | CI Gate                                                                      |
| ------------------------------- | -------------------------------------------------------- | --------------------- | ----------------------- | ---------------------------------------------------------------------------- |
| Cryptography & Flag System      | `core/crypto.ts`                                         | **95%**               | **90%**                 | `npm run test:coverage` + `core/crypto.test.ts`, `core/flag-system.test.ts`  |
| Auth, RBAC, CSRF & Internal Key | `apps/portal/http.ts`                                    | **90%**               | **85%**                 | `apps/portal/auth-rbac.test.ts`, `apps/portal/api-internal.test.ts`          |
| Tenant Isolation Engine         | `apps/lab-shop/tenant.ts`, `apps/lab-shop/serverless.ts` | **90%**               | **85%**                 | `apps/lab-shop/tenant-isolation.test.ts`, `apps/lab-shop/serverless.test.ts` |
| Hint Gating & Note Validation   | `core/hints.ts`                                          | **90%**               | **85%**                 | `core/hints.test.ts`, `core/hints-parser.test.ts`                            |

---

## 3. Test Pyramid & Regression Matrix (`QAT-009`–`QAT-046`)

### 3.1 Layer 1 — Unit Tests (`QAT-009`–`QAT-017`)

| Capability                                          | Verification Coverage                                                                | Test Suite(s)                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Secret derivation (`labSecret`)                     | Fixed test vectors, key-version rotation, determinism                                | `core/crypto.test.ts`                                             |
| Flag derivation (`flagFor`)                         | Fixed vectors, distinct per `(lab, uid)`, constant-time verification                 | `core/crypto.test.ts`, `core/flag-system.test.ts`                 |
| Flag verification branches                          | Valid, wrong, cross-user, cross-lab, normalized whitespace/case                      | `core/flag-system.test.ts`                                        |
| Hint unlock rules (`unlockedLevel`, `validateNote`) | All L0–L4 transitions, time/wrong-submit/note boundaries, spam rejection             | `core/hints.test.ts`                                              |
| `lab.yaml` contract parser                          | Valid manifests, missing fields, bad class/mode/tags, duplicate IDs                  | `core/spec.test.ts`, `cli/lab-unique.test.ts`                     |
| `hints.md` parser & linter                          | Missing levels, empty sections, hardcoded flags, L2 question check, spoiler payloads | `core/hints-parser.test.ts`, `cli/lab-hints-lint.test.ts`         |
| Lab lock calculation (`computeLabLocks`)            | Chapter gating, capstone completion unlocks, prerequisite chains                     | `apps/portal/capstone-ch01.test.ts`, `apps/portal/portal.test.ts` |
| Active time calculation (`touch`)                   | Burst pings, idle gaps (>5 min capped), duplicate timestamps                         | `core/hints.test.ts`                                              |
| Rate limiter window boundaries                      | Exact limit, limit+1 `429`, window expiry reset, `Retry-After` headers               | `core/store.test.ts`, `apps/portal/resilience.test.ts`            |

### 3.2 Layer 2 — API, Data Access & Firestore Security Rules (`QAT-018`–`QAT-028`)

| Capability                                           | Verification Coverage                                                                     | Test Suite(s)                                                                                     |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Data access layer (`MemoryStore` & `FirestoreStore`) | CRUD, codecs, atomic invite claim, rate limits, GDPR export/delete                        | `core/store.test.ts`, `core/store-codec.test.ts`, `core/data-model.test.ts`                       |
| Lab endpoints (`/api/labs/*`)                        | List, detail, open, launch, heartbeat, reset, instance status, 401/403/404/429            | `apps/portal/portal.test.ts`, `apps/portal/academy.test.ts`                                       |
| Flag submission endpoint                             | Valid, invalid, cross-user silent review, cross-lab, repeat idempotency, rate limit       | `apps/portal/hints-anticheat.test.ts`, `apps/portal/resilience.test.ts`                           |
| Hint & note endpoints                                | L0–L4 gating, note validation, revision history, 403 locked levels, capstone zero-hints   | `apps/portal/hints-anticheat.test.ts`                                                             |
| Instructor & Admin endpoints                         | Overview KPIs, users, suspicious queue, CSV exports, publish override, student `403`      | `apps/portal/admin.test.ts`, `apps/portal/admin-console.test.ts`, `apps/portal/auth-rbac.test.ts` |
| Internal service endpoints                           | Missing key `401`, wrong key `403`, valid key `200`, dual-key rotation, private-IP policy | `apps/portal/api-internal.test.ts`                                                                |
| Invite & activation flows                            | Valid, expired, single-use consumed, revoked, duplicate claim `409`                       | `apps/portal/admin-invites.test.ts`, `apps/portal/auth-e2e.test.ts`                               |
| Firestore Rules & Emulator suite                     | Collection isolation, learner vs staff roles, forged/unverified claims rejected           | `npm run test:firestore`, `core/firebase-config.test.ts`                                          |

### 3.3 Layer 3 — 4-Stage Lab Verifier & Adversarial Isolation Tests (`QAT-029`–`QAT-033`)

Every lab in `labs/` MUST pass all 4 stages executed by `npm run verify`:

1. **Contract & Static Lint**: Valid `lab.yaml`, `brief.md`, `hints.md` (zero hardcoded flags/spoilers), unique ID, required scripts.
2. **Intended Exploit (`verify.intended.ts`)**: Proves the single intended vulnerability is reliably exploitable and yields `flagFor(labSecret, uid)`.
3. **Negative Guardrails (`verify.negative.ts`)**: Proves authentication, unexploited endpoints, and non-target protections remain intact.
4. **Universal Cross-Tenant Isolation (`runCrossTenantIsolationCheck`)**: Proves unauthenticated/forged/expired `/enter` tokens return `401`, web-root probes (`/flag`, `/.env`) leak nothing, `X-Powered-By` is absent, Tenant B never observes or submits Tenant A's flag, and resetting Tenant B never alters Tenant A's database state.

**Adversarial Verification Drills (`QAT-031`–`QAT-033`)**:

- **Class A Tenant Isolation**: `apps/lab-shop/tenant-isolation.test.ts` and `apps/lab-shop/modules/tenant-isolation.test.ts` assert per-tenant SQLite file/memory isolation and intentionally probe cross-tenant filters.
- **Class B Container Hardening**: `apps/orchestrator/isolation.test.ts` and `apps/orchestrator/orchestrator.test.ts` verify non-root UID, dropped Linux capabilities, read-only rootfs, no-new-privileges, memory/CPU/PIDs limits, and network egress blocks — failing immediately if any container hardening flag is weakened.
- **Intended Exploit Sensitivity**: Temporarily patching a lab's intended vulnerability causes `npm run lab -- verify <lab-id>` to fail red at Stage 2, proving tests cannot produce false-positive passes.

### 3.4 Layer 4 — Multi-Service End-to-End Journeys (`QAT-034`–`QAT-046`)

Implemented in `apps/portal/e2e-journey.test.ts` (in-process real loopback HTTP servers for BOTH `createPortalApp` and `createServerlessLabHandler`) and `cli/e2e-portal.ts`:

- **Fast Test Authentication (`QAT-035`)**: Invite-code / fixture session login helpers allow E2E tests to authenticate deterministically in one HTTP call without brittle UI form scraping.
- **Journey 1 (Onboarding -> Live Solve -> Certificate -> Showcase)**: Login -> accept academy rules -> set unique `@handle` (and `409 HANDLE_TAKEN` check) -> browse catalog -> open lab -> receive signed launch URL -> exploit live VPS-less `lab-shop` (`ch01-orders-idor` & `ch01-admin-access`) -> extract tenant-derived flags -> submit to Portal -> verify `solvedAt`, Leaderboard XP/ELO/League/First Bloods, Analytics & Weekly Goal, PDF 1.4 Certificate download (`%PDF-1.4`...`%%EOF`), unauthenticated `/api/public/certificates/:certId`, and unauthenticated `/api/public/users/:handle`.
- **Journey 2 (Hints & Notes -> Anti-Cheat -> Admin Resolution)**: Wrong submits -> spam reflection note rejected -> valid 3-line reflection note unlocks L3 -> cross-user flag submit returns generic wrong response + silent `reviewQueue` entry -> staff inspects `/api/admin/suspicious`, resolves with neutral note -> verified in `/api/admin/audit-logs`; student receives `403`.
- **Journey 3 (API Token & Session Revocation -> GDPR Export & Self-Delete)**: Create `try2at_...` token -> Bearer auth API call -> revoke (`401`) -> revoke other device sessions -> export GDPR JSON archive -> self-delete account (`DELETE /api/me`) -> verify full purge & session invalidation.
- **Journey 4 (Capstone & Expired Token Handling)**: Capstone zero-hints enforcement, internal-key numeric step reporting, expired session cookie (`401 unauthenticated`), and expired lab launch token (`401`).

---

## 4. Load, Concurrency & Performance Budgets (`QAT-047`–`QAT-049`)

### 4.1 Automated Benchmark Suite (`npm run bench` / `cli/load-bench.ts`)

| Workload                                                                              | Requests | Concurrency | Error Rate Budget | p95 Latency Budget |
| ------------------------------------------------------------------------------------- | -------- | ----------- | ----------------- | ------------------ |
| Portal `GET /api/healthz`                                                             | 200      | 25          | **0.00%**         | `<= 250 ms`        |
| Portal `GET /api/labs` (authenticated)                                                | 150      | 20          | **0.00%**         | `<= 500 ms`        |
| Portal `GET /api/leaderboard` (24 seeded learners)                                    | 100      | 15          | **0.00%**         | `<= 500 ms`        |
| Serverless `lab-shop` multi-tenant `/enter` + storefront + `/api/status` (16 tenants) | 80       | 16          | **0.00%**         | `<= 1000 ms`       |

### 4.2 Orchestrator & Web Frontend Budgets (`QAT-048`, `QAT-049`)

- **Orchestrator Provisioning (Class B)**: Target container start `p95 <= 5.0 s`, cold failure rate `< 1%`, enforced with TTL sweeper and queue saturation caps (`apps/orchestrator/orchestrator.test.ts`).
- **Frontend Core Web Vitals (`apps/web`)**:
  - Largest Contentful Paint (LCP): `<= 2.5 s` on 4G / mid-tier laptop
  - First Contentful Paint (FCP): `<= 1.5 s`
  - Cumulative Layout Shift (CLS): `<= 0.1`
  - Interaction to Next Paint (INP): `<= 200 ms`
  - Production build verification: `npm.cmd --prefix apps/web run build` must exit `0` with zero TypeScript or bundler errors.

---

## 5. Accessibility (WCAG 2.1 AA) & Visual Regression (`QAT-050`–`QAT-053`)

1. **Automated A11y Checks (`QAT-050`)**: `apps/web/ux-design.test.ts` validates semantic landmark regions, accessible labels, focus-visible ring tokens, color contrast token ratios (`>= 4.5:1` body text, `>= 3:1` UI components), and reduced-motion media query support in CI.
2. **Keyboard-Only End-to-End Walkthrough (`QAT-051`)**: Every major release verifies completing one full lab cycle (sign in -> accept rules -> open lab -> launch -> open hint drawer -> submit reflection note -> submit flag) using `Tab`, `Shift+Tab`, `Enter`, `Space`, and `Escape` only, with zero focus traps and visible focus indicators.
3. **Screen Reader Audit (`QAT-052`)**: Verify NVDA (Windows) / VoiceOver (macOS) announcements on login errors (`role="alert"`), flag submission feedback (`aria-live="polite"`), modal dialogs (`aria-modal="true"`), and lab status badges. Document any friction as a P2 bug before GA.
4. **Visual Regression (`QAT-053`)**: Capture baseline screenshots across desktop (`1440x900`) and mobile (`390x844`) viewports in both light and dark themes for `/`, `/labs`, `/labs/[id]`, `/leaderboard`, `/analytics`, `/profile`, and `/admin` before major UI releases; flag unintended layout shifts or clipping.

---

## 6. Bug Severity Triage & Flaky / Skipped Test Governance (`QAT-055`–`QAT-058`)

### 6.1 Bug Severity Triage

| Severity          | Definition                                                                                                        | Release Impact                        | Resolution SLA       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------------- |
| **P0 (Blocker)**  | Cross-tenant data/flag leak, auth/RBAC bypass, hardcoded secret/flag, RCE outside container, data loss            | **Immediate release freeze / hotfix** | `< 24 hours`         |
| **P1 (Critical)** | Lab unsolvable (`verify.intended` fails), portal 5xx on core journey, broken flag grading or certificate issuance | **Blocks release**                    | `< 48 hours`         |
| **P2 (Major)**    | Incorrect analytics metric, keyboard/a11y navigation barrier, degraded p95 latency beyond budget                  | Fix before next minor release         | `< 1 sprint`         |
| **P3 (Minor)**    | Cosmetic copy/alignment issue, non-blocking tooltip polish                                                        | Backlog triage                        | Next scheduled cycle |

### 6.2 Flaky Test Detection & Quarantine Workflow (`QAT-055`, `QAT-056`)

- **Detection**: Any test failing intermittently across 2 consecutive CI re-runs on the same commit SHA is logged in the Flaky Test Tracker (issue label `qa:flaky`) with failure logs, seed/port info, and frequency.
- **Remediation SLA**:
  - Root-cause & fix within **5 business days** (preferred: replace arbitrary `setTimeout` sleeps with readiness polling, ephemeral ports `127.0.0.1:0`, and per-test isolated stores).
  - Never leave a quarantined test open indefinitely; if unfixed past 10 business days, escalate to sprint blocker.

### 6.3 Skipped Test Policy & Monthly Audit (`QAT-057`, `QAT-058`)

- **Strict Skip Rule**: `test.skip(...)` or `it.skip(...)` is prohibited on `main` unless accompanied inline by a tracking issue reference (e.g., `// SKIP(ISSUE-123): reason & target fix date`). Security invariant tests (`QAT-060`) may **never** be skipped.
- **Monthly Review Cadence**: On the first business Monday of every month, the QA/Engineering rotation audits all `.skip(` occurrences via repository search, verifies linked issues, and either re-enables or removes obsolete skips.

---

## 7. Pre-Release Verification & Staging Smoke Checklist (`QAT-054`)

Execute this checklist sequentially before any production deployment or major cohort launch:

- [ ] `npm.cmd run typecheck` exits `0` (workspace + `apps/web`).
- [ ] `npm.cmd test` exits `0` with zero skipped security tests and zero failures.
- [ ] `npm.cmd run verify` exits `0` across 100% of published labs (all 4 stages green).
- [ ] `npm.cmd run check:flags` and `npm.cmd run check:security` exit `0`.
- [ ] `npm.cmd run bench` exits `0` with `0.00%` error rate and all p95 budgets passing.
- [ ] `npm.cmd --prefix apps/web run build` exits `0` with clean production bundle.
- [ ] Staging smoke: Learner signs in, accepts rules, sets `@handle`, launches live Class A lab, exploits vulnerability, submits flag, downloads PDF 1.4 certificate, and verifies `/verify/<certId>` unauthenticated.
- [ ] Staging smoke: Cross-user flag submission returns generic wrong answer and appears in `/admin` suspicious review queue; staff resolves with neutral note and sees `audit_logs` record.
- [ ] Staging smoke: API token creation, Bearer call, immediate revocation (`401`), GDPR JSON export, and self-delete purge succeed cleanly.
- [ ] Staging smoke: Health endpoints (`/api/healthz`, `/healthz`) return `200 OK` with zero secrets leaked in responses or logs.

---

## 8. Contributor Guide: How to Write Tests (`QAT-059`)

### 8.1 Unit Test Example (`core/<feature>.test.ts`)

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { flagFor, labSecret } from './crypto.ts';

test('deterministic per-user flag derivation', () => {
  const secret = labSecret('test-master-secret-0123456789abcdef', 'ch01-orders-idor');
  assert.notEqual(flagFor(secret, 'u_alice'), flagFor(secret, 'u_bob'));
});
```

### 8.2 Portal Integration Test Example (`apps/portal/<feature>.test.ts`)

```ts
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { Client } from '../../cli/harness.ts';
import { MemoryStore } from '../../core/store.ts';
import { createPortalApp } from './app.ts';
import { loadConfig } from './config.ts';

test('protected route rejects unauthenticated requests', async () => {
  const store = new MemoryStore();
  const cfg = loadConfig({
    MASTER_SECRET: 'test-master-secret-0123456789abcdef',
    ALLOW_UNVERIFIED: '1',
  });
  const server = createServer(createPortalApp(cfg, store));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try {
    const port = (server.address() as AddressInfo).port;
    const res = await new Client(`http://127.0.0.1:${port}`).get('/api/labs');
    assert.equal(res.status, 401);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});
```

### 8.3 Lab Verifier Pair (`labs/<id>/verify.intended.ts` & `verify.negative.ts`)

- `verify.intended.ts`: Enter as `u_student1` via `ctx.enter('u_student1')`, execute the realistic exploit chain, and assert extracted flag equals `ctx.flag('u_student1')`.
- `verify.negative.ts`: Assert unauthenticated/wrong-credential access fails and unrelated guardrails remain intact.
- Always run `npm.cmd run lab -- verify <id>` after authoring a new lab.

---

## 9. Twelve Platform Invariants -> Automated Test Traceability Matrix (`QAT-060`)

Every architectural and security invariant has at least one automated test enforcing it in CI. No cell is empty.

| #   | Platform Security / Architecture Invariant                                                                                                                                                               | Automated Test Suite(s)                                                                                                                                                         | CI Command                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1   | **Zero hardcoded flags or secrets in source/docs/hints** — all flags dynamically derived via HMAC (`flagFor(labSecret, uid)`)                                                                            | `cli/check-flag-security.ts`, `core/crypto.test.ts`, `core/flag-system.test.ts`, `cli/lab-hints-lint.test.ts`                                                                   | `npm run check:flags` & `npm test`    |
| 2   | **Per-user unique flags & constant-time verification** — distinct tenants never share flags; no timing oracle                                                                                            | `core/crypto.test.ts`, `core/flag-system.test.ts`, `apps/portal/resilience.test.ts`                                                                                             | `npm test`                            |
| 3   | **Strict Class A per-tenant isolation** — isolated SQLite DB per tenant, zero cross-tenant flag/data bleed, independent `/api/reset`                                                                     | `apps/lab-shop/tenant-isolation.test.ts`, `apps/lab-shop/modules/tenant-isolation.test.ts`, `apps/portal/resilience.test.ts`, `cli/harness.ts` (`runCrossTenantIsolationCheck`) | `npm test` & `npm run verify`         |
| 4   | **Strict Class B container isolation & resource caps** — non-root, cap-drop ALL, read-only rootfs, no-new-privileges, egress block, TTL reaper                                                           | `apps/orchestrator/isolation.test.ts`, `apps/orchestrator/orchestrator.test.ts`                                                                                                 | `npm test`                            |
| 5   | **Single intended vulnerability per lab** — intended exploit succeeds while non-target protections remain enforced                                                                                       | Every `labs/*/verify.intended.ts` & `labs/*/verify.negative.ts`                                                                                                                 | `npm run verify`                      |
| 6   | **Server-side hint gating & reflection note quality** — locked hint levels never leak content/length/hash; spam notes cannot unlock L3; capstones allow zero hints                                       | `core/hints.test.ts`, `core/hints-parser.test.ts`, `apps/portal/hints-anticheat.test.ts`, `apps/portal/e2e-journey.test.ts`                                                     | `npm test`                            |
| 7   | **Silent, non-punitive anti-cheat & neutral staff review** — cross-user flag submit returns identical generic wrong response, creates silent `reviewQueue` item, audited upon staff resolution           | `apps/portal/hints-anticheat.test.ts`, `apps/portal/admin-console.test.ts`, `apps/portal/e2e-journey.test.ts`                                                                   | `npm test`                            |
| 8   | **Role-based access control & internal-key isolation** — students cannot access `/api/admin/*` (`403`); `/api/internal/*` and `/steps` reject cookies/tokens and require constant-time `X-Internal-Key`  | `apps/portal/auth-rbac.test.ts`, `apps/portal/api-internal.test.ts`, `apps/portal/e2e-journey.test.ts`                                                                          | `npm test`                            |
| 9   | **CSRF, body-size limits, security headers & secret redaction** — cookie writes require `X-Requested-With: fetch` + Origin check; 16KB/32KB limits return `413`; logs/errors never leak secrets or flags | `apps/portal/observability-security.test.ts`, `apps/portal/resilience.test.ts`, `cli/security-check.ts`                                                                         | `npm run check:security` & `npm test` |
| 10  | **Idempotent solve recording & accurate rate limiting under concurrency** — parallel valid submits create exactly 1 solve event; parallel wrong submits enforce exact 10/5m window (`429`)               | `apps/portal/resilience.test.ts`, `apps/portal/portal.test.ts`                                                                                                                  | `npm test`                            |
| 11  | **Immediate token/session revocation & GDPR data purge** — revoked `try2at_...` tokens and sessions immediately return `401`; `DELETE /api/me` purges user records and invalidates active sessions       | `apps/portal/account.test.ts`, `apps/portal/me-account.test.ts`, `apps/portal/e2e-journey.test.ts`                                                                              | `npm test`                            |
| 12  | **Zero-secret client bundle boundary & Firestore rules isolation** — server secrets/crypto never imported by `apps/web` client components; Firestore rules deny cross-user access and forged claims      | `core/client-boundary.test.ts`, `core/firebase-config.test.ts`, `npm run test:firestore`                                                                                        | `npm test` & `npm run test:firestore` |
