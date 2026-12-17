# Try2AT Auto Lab Verifier Architecture & Operations (`VER`)

> **CLI Entrypoint:** `cli/lab.ts verify` · **Harness:** `cli/harness.ts` · **Reporting:** `cli/verifier-report.ts`

The Auto Lab Verifier proves that every lab in Try2AT is **solvable via its intended exploit**, **unsolvable via normal usage**, **strictly isolated across tenants**, and **compliant with the Lab Contract** before learners can launch it.

---

## 1. Runner Selection & Shared Harness (`VER-001`..`VER-013`)

### Why Native Node.js `fetch` + `cli/harness.ts` (`VER-001`)

- Zero heavy browser binary overhead for HTTP/API verification; native `fetch` with `AbortSignal` provides clean timeout cancellation.
- Built-in cookie-jar `Client` maintains per-user sessions across redirects, form submissions, and JSON API calls (`VER-003`).
- Spawns each lab on an ephemeral OS-assigned port (`0`) with a dedicated temporary `DATA_DIR` (`mkdtempSync`) and isolated `LAB_SECRET` derived from a verify-only test master secret (`VER-009`, `VER-012`).
- Guaranteed teardown in `finally` kills child processes (`SIGKILL`) and removes temporary SQLite databases even on mid-run failure or timeout (`VER-010`, `VER-011`).

### Harness Helpers (`Ctx`)

- `ctx.enter(userId)` — Issues a signed `/enter?token=...` launch token (matching portal handoff) and returns a session-bound `Client`.
- `ctx.anon()` — Returns an unauthenticated `Client` with an empty cookie jar.
- `ctx.flag(userId)` — Computes the exact expected flag via `flagFor(secret, userId)` (`VER-005`).
- `ctx.forgeToken(secret, userId, ttlSec)` — Crafts invalid or expired tokens for negative auth checks.
- `ctx.signal` — `AbortSignal` bound to the per-lab `--timeout-ms` timer (`VER-008`).

---

## 2. The 4-Stage Verification Pipeline

Every lab executes four ordered stages inside `verifyLab(id, opts)`. Any stage failure halts that lab with clear stage attribution, error detail, and duration telemetry (`VER-006`).

| Stage | Name                 | What It Verifies                                                                                                                                                                                                             | Key Invariants                  |
| ----- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| **1** | `contract-lint`      | Full `validateLabDirectory(id)` check: `lab.yaml` Zod schema + line numbers, 7 required files, theme & module existence, `hints.md` L0–L4 anti-spoiler (or capstone zero-hints), zero hardcoded flags, `// VULN(...)` marker | `CON-007`..`CON-017`, `VER-050` |
| **2** | `initial-zero-flag`  | Audits `seed.ts` (no `flagFor`, no `FLAG{...}`), anonymous `/`, and initial authenticated `/` + `/account` HTML responses for zero flag leakage                                                                              | `FLG-037`..`FLG-039`, `VER-020` |
| **3** | `intended`           | Runs `verify.intended.ts` inside an ephemeral lab instance; validates deterministic `flagFor` derivation and distinct flags across users                                                                                     | `VER-014`..`VER-017`            |
| **4** | `negative-isolation` | Runs `verify.negative.ts` **plus** the automatic universal Class A isolation suite (`runCrossTenantIsolationCheck`)                                                                                                          | `VER-018`..`VER-031`            |

### Universal Class A Isolation Suite (`VER-026`..`VER-031`)

Because lab authors must never have to re-implement tenant isolation tests manually, Stage 4 automatically executes `runCrossTenantIsolationCheck()` on every Class A lab:

1. **Launch token hygiene (`VER-019`):** `/enter` without token, with wrong secret, or expired token returns `401`.
2. **Web-root & header hygiene (`VER-025`, `VER-031`):** `/flag`, `/flag.txt`, `/.env` never return any `FLAG{...}` literal; `X-Powered-By` is absent.
3. **Distinct tenant flags (`VER-023`):** `flag(tenantA) !== flag(tenantB)`.
4. **Cross-tenant solve & submission isolation (`VER-022`, `VER-023`, `VER-027`):**
   - Tenant A submits its own valid flag (`solved: true`).
   - Tenant B's `/api/status` remains `solved: false`.
   - Tenant B submitting Tenant A's flag to `/api/submit-flag` receives `400 { correct: false }`.
   - Tenant B responses across `/`, `/account`, `/api/status`, `/api/orders`, `/tools/email`, `/tools/webhook` never contain Tenant A's flag.
5. **Reset isolation (`VER-029`):** Calling `POST /api/reset` as Tenant B leaves Tenant A's `solved: true` state intact.

### Class B Container Checks (`VER-030`, `VER-032`)

For Class B labs (`class: B`), container orchestration enforces non-root UID execution (`VER-032`), read-only rootfs, `network: none | internal`, CPU/memory cgroup caps declared in `lab.yaml#resources`, and container-scoped `FLAG` env injection with zero cross-container mounts.

---

## 3. CLI Usage, Exit Codes & Structured Reports (`VER-006`..`VER-008`, `VER-041`..`VER-044`)

```bash
# Verify all labs (default sequential, updates data/health.json)
npm run verify

# Verify specific labs in parallel with strict timeout & retries
npm run lab -- verify ch01-orders-idor ch01-admin-access --concurrency 2 --timeout-ms 20000 --retries 1

# Emit machine-readable JSON to stdout & save JUnit XML or Markdown report
npm run lab -- verify --all --json --report data/verify-report.xml
npm run lab -- verify --all --report data/verify-report.md --history data/verify-history.json --budget-ms 60000
```

### Deterministic Exit Codes

- `0` — All targeted labs passed all 4 stages.
- `1` — One or more labs failed verification or contract validation.
- `2` — Invalid CLI flags, unknown lab ID, or runtime configuration error.

### Report Formats (`cli/verifier-report.ts`)

- **JSON (`VerifierRunReport`):** `schemaVersion: 1`, `generatedAt`, `totalLabs`, `passed`, `failed`, `flakyCount`, `durationMs`, `timeoutMs`, `durationBudgetMs`, `budgetExceeded`, `exitCode`, and per-lab `stages[]`.
- **Portal Health Bridge (`data/health.json`):** Written via `toHealthJson(report)` so `apps/portal/labs-service.ts` and `/api/admin/labs` immediately reflect live verifier health, auto-hiding failing labs (`VER-037`) and auto-reopening once green (`VER-039`).
- **JUnit XML (`.xml`):** Native CI test result ingestion for GitHub Actions / GitLab CI.
- **Markdown (`.md`):** PR summary table highlighting slow or flaky labs (`VER-042`, `VER-043`).

---

## 4. CI Scheduling, Flakiness Policy & Meta-Testing (`VER-033`..`VER-049`)

- **Pull Requests (`VER-033`, `VER-034`):** PRs modifying `labs/<id>/**` run `lab verify <id>`; PRs modifying `core/`, `apps/lab-shop/`, or `package.json` run `lab verify --all` (`VER-036`).
- **Weekly Full Sweep (`VER-035`, `VER-038`):** Scheduled full-catalog run archives reports to history (`VER-041`), updates `data/health.json`, hides failing labs (`VER-037`), and alerts operators on regression.
- **Flakiness Detection & Quarantine (`VER-044`, `VER-045`):** `detectFlakiness(history)` flags any lab that oscillates pass/fail or passes only after retries (`flaky: true`). Flaky labs are tracked in the weekly audit with a 7-day remediation SLA; unresolved flaky labs are unpublished until deterministic.
- **Meta-Testing the Verifier (`VER-046`, `VER-047`):**
  - Patching the intended vulnerability MUST cause Stage 3 (`intended`) to fail.
  - Breaking tenant isolation MUST cause Stage 4 (`negative-isolation`) to fail.
  - Both invariants are covered by automated tests in `core/lab-contract-verifier.test.ts`.

---

## 5. Troubleshooting Verification Failures (`VER-048`, `VER-049`)

| Failed Stage         | Common Root Cause                                                                           | Fix                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `contract-lint`      | Missing file, bad `lab.yaml` field, L0–L3 spoiler in `hints.md`, missing `// VULN(...)`     | Run `npm run lab -- validate <id>` to inspect exact file and line number.                               |
| `initial-zero-flag`  | `seed.ts` imports `flagFor` or storefront renders flag before exploit                       | Remove flag from seed; compute `flagFor(ctx.secret, s.tenant)` dynamically inside the vulnerable route. |
| `intended`           | Exploit route changed, seed credentials mismatch, or wrong user's flag returned             | Confirm route computes `flagFor(ctx.secret, s.tenant)` and matches `verify.intended.ts` assertions.     |
| `negative-isolation` | Unauthenticated route returns 200 with flag, or shared in-memory state leaks across tenants | Ensure `ctx.needTenant` guards the route and all mutable state lives in per-tenant SQLite (`req.db`).   |
| `LabTimeoutError`    | Infinite loop, unclosed request, or slow startup                                            | Run `npm run lab -- verify <id> --timeout-ms 45000` and inspect server logs.                            |
