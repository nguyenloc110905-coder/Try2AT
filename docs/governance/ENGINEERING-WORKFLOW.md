# Try2AT Engineering Workflow & Team Governance SOP

Practical delivery standards, ownership rules, PR review discipline, communication cadence, onboarding roadmap, and change governance for the Try2AT engineering team (`TEA-001` – `TEA-025`, `TEA-030` – `TEA-040`).

---

## 1. Topic Ownership, Board States & WIP Limits (`TEA-001` – `TEA-007`, `TEA-035` – `TEA-037`)

### Topic-First Ownership (`TEA-001`, `TEA-005`)

A single owner drives an entire vertical topic (`FLG`, `TEN`, `ISO`, `POR`, `WEB`, `SHP`, `HRP`, `CON`, `OBS`, `SEC`) from design to verification to minimize context switching and preserve architectural coherence.

| Topic Domain          | Codebase Scope                                                    | Primary Focus                                            | Backup / Bus-Factor Rule                         |
| :-------------------- | :---------------------------------------------------------------- | :------------------------------------------------------- | :----------------------------------------------- |
| `FLG` / `SEC`         | `core/crypto.ts`, `cli/check-flag-security.ts`, `firestore.rules` | Flag PRF, secret boundaries, security gates              | Mandatory dual-owner knowledge (`TEA-035`)       |
| `TEN` / `SHP` / `HRP` | `apps/lab-shop/`, `apps/hr-portal/`                               | Class A tenant SQLite, themes, modules, HR surfaces      | Mandatory dual-owner knowledge                   |
| `ISO` / `ORC` / `INF` | `apps/orchestrator/`, `deploy/`, `infra/`                         | Class B sandboxing, Caddy, CI/CD, runtime hardening      | Mandatory dual-owner knowledge                   |
| `POR` / `DAT` / `AUT` | `apps/portal/`, `core/store*.ts`                                  | REST API, Auth/RBAC, Firestore/Memory adapters           | Cross-reviewed across backend engineers          |
| `WEB` / `VIS` / `UXA` | `apps/web/`                                                       | Next.js App Router, design tokens, WCAG AA accessibility | Paired with Portal owner on API contract changes |
| `CON` / `HNT` / `VER` | `labs/`, `cli/lab*.ts`                                            | Lab content, hints L0–L4, 4-stage verifier               | Reviewed by Security + Curriculum maintainers    |

### High-Risk Two-Person Rule (`TEA-006`)

Changes touching high-risk security boundaries (`FLG`, `TEN`, `ISO`, `firestore.rules`, `storage.rules`, `deploy/`, `core/crypto.ts`) require explicit two-person verification enforced via [`.github/CODEOWNERS`](../../.github/CODEOWNERS) and branch protection ([BRANCH-PROTECTION.md](../BRANCH-PROTECTION.md)).

### Board Mapping, 5 Card States & WIP Limit (`TEA-002`, `TEA-003`, `TEA-004`)

Every backlog task ID maps 1:1 to a tracked card with strictly **5 states**:

1. **Backlog:** Triaged task ID with dependencies listed; not yet ready to pull.
2. **Ready:** Meets all Definition of Ready criteria; unblocked and sized (`S`/`M`/`L`).
3. **In Progress:** Actively assigned to one engineer (**WIP limit: max 2 active tasks per engineer**).
4. **In Review:** PR open with full Verification Gate passing and review requested.
5. **Done:** Merged, verified green on target branch, and state checkpoint recorded.

### Anti-Tribal-Knowledge & Handoff Checklists (`TEA-007`, `TEA-035`, `TEA-036`, `TEA-037`)

- **Zero Tribal Knowledge (`TEA-036`):** Every environment variable (`docs/ENV.md`), deployment step (`docs/runbooks/DEPLOYMENT.md`), and incident response (`docs/runbooks/README.md`) MUST live in the repository — never solely in chat history or personal notes.
- **Bus-Factor Rotation (`TEA-035`):** Rotate PR reviews and run quarterly pairing sessions on `FLG`, `TEN`, `ISO`, and `firestore.rules` so at least two engineers can operate every critical subsystem independently.
- **Topic / PTO Handover Checklist (`TEA-007`, `TEA-037`):** Before changing topic ownership or taking leave (>2 business days), the outgoing owner MUST:
  - [ ] Update status on all active/blocked cards and push WIP branches.
  - [ ] Link relevant ADRs, runbooks, and open follow-up issues in the handover note.
  - [ ] Confirm backup owner has read/write access and can run local verification cleanly.

---

## 2. Definition of Ready, Definition of Done & Blocked Tasks (`TEA-008` – `TEA-010`, `TEA-038`)

### Definition of Ready (`TEA-008`)

A task may move to **Ready** only when:

1. Objective and acceptance criteria ("Done when...") are concrete and testable.
2. Upstream dependencies are completed or explicitly mocked.
3. Security impact (`Class A`/`Class B`, secrets, auth, or tenant isolation) is identified.
4. Estimated size is `S` or `M` (tasks sized `L` are decomposed before starting).

### Definition of Done — 6 Mandatory Conditions (`TEA-009`)

A task is **Done** only when all 6 conditions hold (mirrored in [`CONVENTIONS.md`](../../CONVENTIONS.md)):

1. Code implements the exact acceptance criteria without unrelated scope creep.
2. Automated tests cover happy paths, edge cases, and security/isolation boundaries.
3. Verification Gate exits `0`: `typecheck`, `test`, `verify`, `check:flags`, `check:security`, and `web:build` (if `apps/web` changed).
4. Zero violations of the [12 Security Invariants](../INVARIANTS.md).
5. Related documentation, OpenAPI/specs, or runbooks are updated in the **same PR** (`DOC-039`).
6. Merged cleanly via reviewed PR with no unresolved blocking comments.

### Blocked & Stale Task Protocol (`TEA-010`, `TEA-038`)

- Flag blockers within **4 working hours**; never let an `In Progress` card sit silently stalled.
- Create a dedicated linked blocker task describing the exact impediment and owner.
- During weekly board triage, any card inactive in `In Progress` or `Blocked` for **> 3 business days** is escalated and either split, reassigned, or unblocked immediately.

---

## 3. Code Review Discipline & PR Size Cap (`TEA-011` – `TEA-013`)

### PR Size Cap (`TEA-012`)

- Target **<= 400 net changed lines of code** per PR (excluding generated lockfiles and snapshots).
- **Splitting large changes:** Separate schema/types (`PR 1`), core logic + unit tests (`PR 2`), API/UI wiring (`PR 3`), and docs/migrations when a feature exceeds 400 LOC.

### Review SLA & Comment Severity (`TEA-011`)

- **First response SLA:** Within **1 business day** (<= 4 hours for security P0/P1 fixes).
- **Explicit severity labels on review comments:**
  - `[blocking]` — Correctness bug, invariant violation, missing test, or security flaw; must be resolved before merge.
  - `[suggestion]` — Maintainability or readability improvement; author decides or files follow-up.
  - `[nit]` — Minor style preference; never blocks merge.

### Disagreement Tie-Breaker (`TEA-013`)

If a review thread exceeds **3 back-and-forth comments** without convergence, switch immediately to a 10-minute synchronous call, record the outcome in the PR (or an ADR if architectural), and move forward.

---

## 4. Team Cadence, Communication & Metrics (`TEA-014` – `TEA-019`, `TEA-039`, `TEA-040`)

### Lightweight Meeting Cadence (`TEA-014`, `TEA-018`, `TEA-039`)

- **Async Status Check-In (Mon/Wed/Fri, <= 2 min to write, `TEA-015`):**
  ```text
  - Completed: <TASK-ID + 1 line>
  - Next: <TASK-ID + 1 line>
  - Blockers / Reviews needed: <None or PR link>
  ```
- **Weekly Backlog Grooming & Stale-Task Audit (30 min, `TEA-038`, `TEA-039`):** Prune obsolete tasks, verify priorities, inspect cards stalled >3 days.
- **Stage-Gate Retrospective (45 min after each stage gate, `TEA-018`, `TEA-040`):** Capture What Went Well, What Slowed Us Down, and max 3 concrete Action Items with owners; archive lessons learned under project release notes / sprint logs.

### Communication Channels & Response SLAs (`TEA-016`, `TEA-017`)

- **GitHub Issues / PRs:** All technical decisions, bug reports, lab proposals, and code feedback (source of truth).
- **Team Chat:** Quick unblock questions, pairing requests, and incident alerts (never the sole record of architectural decisions).
- **Response SLAs (`TEA-017`):** P0 security incident `<= 30 min`; active PR blocker `<= 4 business hours`; routine async question `<= 1 business day`.

### Velocity & Empirical Estimation (`TEA-019`)

Track actual completed `S`/`M`/`L` tasks per sprint over rolling 4-week windows to calibrate story-point-to-day conversion from real throughput rather than guesswork.

---

## 5. New Member Onboarding Roadmap (`TEA-020` – `TEA-025`)

### Structured 2-Week Onboarding Path (`TEA-020`)

- **Day 1:** Provision access (`TEA-023`), read `README.md`, `docs/INVARIANTS.md`, `docs/ARCHITECTURE.md`, and run `npm install; npm run setup; npm run dev` locally.
- **Day 2–3:** 45-minute Architecture Walkthrough (`TEA-024`: trust boundaries, Class A vs B, HMAC flags, 4-stage verifier) with assigned **Onboarding Buddy** (`TEA-022`).
- **Day 4–7:** Complete two starter `S`-sized tasks from the Good First Task pool and ship first reviewed PR.
- **Week 2:** Shadow one high-risk review and submit written **Onboarding Friction Notes** (`TEA-025`) so docs are updated immediately (`DOC-044`/`DOC-045`).

### Access Provisioning Checklist (`TEA-023`)

- [ ] GitHub repository read/write access and team membership.
- [ ] Issue tracker / project board access.
- [ ] Team communication channels and incident alert channel.
- [ ] Local dev `.env` generated via `npm run setup` (zero production secrets shared to new laptops).

### Good First Starter Tasks (`S` Size Pool, `TEA-021`)

1. Add a unit test case for a `core/hints.ts` edge condition.
2. Add a missing API error-code test in `apps/portal/`.
3. Improve accessible ARIA label or focus state on a `apps/web` component.
4. Add a new synthetic storefront product category in `apps/lab-shop/seed.ts`.
5. Fix a broken or unclear section in `docs/guides/LEARNER-GUIDE.md`.
6. Add a negative test assertion for cross-tenant isolation on an existing Class A lab.
7. Add a new starter storefront color palette token pair (`dark` + `light`) meeting WCAG AA.
8. Add a `cli/lab.ts lint` check for a common `hints.md` formatting mistake.
9. Document an environment variable default or operational tip in `docs/ENV.md`.
10. Expand `core/docs-legal.test.ts` with an additional static hygiene assertion.

---

## 6. Change Governance & Contributor Recognition (`TEA-030` – `TEA-034`)

- **Amending the 12 Security Invariants (`TEA-031`):** No single engineer may relax an invariant unilaterally. Requires a written RFC/ADR in `docs/04-DECISIONS.md`, security impact analysis, and unanimous agreement among topic owners (`FLG`, `TEN`, `ISO`, `SEC`).
- **Adding Architectural Decisions (`TEA-032`):** Append a new dated entry to `docs/04-DECISIONS.md` following the immutable ADR format; never silently rewrite historical entries (mark old decisions `Superseded by <ADR>` instead).
- **Evolving Frozen `lab.yaml` Schema (`TEA-033`):** Backward-compatible optional fields require Zod schema update in `core/spec.ts`, updated `docs/guides/LAB-AUTHORING-GUIDE.md`, and unit test coverage. Breaking changes require a versioned migration script across all `labs/*/lab.yaml` verified via `cli/lab.ts lint` and `npm run verify`.
- **Spec-First Portal Changes (`TEA-034`):** Update `docs/API-CONTRACT.md` / `docs/openapi.json` and screen/data specs in the **same PR before or alongside implementation** (enforced via `.github/pull_request_template.md`).
- **Contributor Recognition (`TEA-030`):** Every merged lab, code, or documentation contributor is credited in `docs/CHANGELOG.md` release notes and repository contributor history under MIT attribution.
