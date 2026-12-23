# Try2AT Capstone Assessment System

This document specifies the design principles, security invariants, API protocols, prerequisite gating, and authoring checklist for Try2AT **Capstone Assessments** (`mode: capstone`).

---

## 1. Purpose & Design Principles

Each curriculum chapter concludes with a **Capstone Assessment** that evaluates independent, unguided application of the vulnerability classes taught across that chapter.

A valid Try2AT capstone follows five core invariants:

1. **Chained Multi-Stage Architecture:** A capstone combines multiple distinct vulnerability classes from its chapter (for example, three sequential stages in Chapter 1) where each stage produces an intermediate artifact required by the next stage.
2. **Non-Skippable Dependencies:** Skipping Stage 1 must prevent completing Stage 2; skipping Stage 2 must prevent completing Stage 3. Every stage must validate the prerequisite artifact before allowing forward progression.
3. **Per-Tenant Cryptographic Derivation:** Every intermediate secret, token, non-sequential identifier, or obscured route slug MUST be derived per tenant via `derive(secret, purpose, tenantId)` in `core/crypto.ts`. The final flag MUST be computed on demand via `flagFor(secret, tenantId)`. Static or cross-tenant reusable values are prohibited.
4. **Single-Mechanism Isolation per Stage:** Each vulnerable stage disables only its single intended security control and documents it with a `// VULN(<lab-id>): ...` marker. All unrelated protections (tenant isolation, CSRF where applicable, session binding, security headers) remain intact.
5. **Distinct Module & Theme Composition:** The capstone uses a visual theme and module combination distinct from adjacent guided labs in the same chapter.

---

## 2. Zero-Tags, Zero-Class & Zero-Hints Enforcement

Capstones test unguided reconnaissance and reasoning. Vulnerability metadata and guided hints are stripped at every layer of the stack:

### Schema & Static Contract Layer (`core/spec.ts`, `cli/lab-hints-lint.ts`)

- `lab.yaml` MUST set `mode: capstone` and `tags: []`. Declaring any tag fails `LabSpecStrictSchema` (`CON-011`).
- `hints.md` MUST NOT contain guided hint headers (`## L1`, `## L2`, `## L3`, `## L4`) or hardcoded `FLAG{...}` strings.
- The official walkthrough lives in a separate `writeup.md` file inside the lab directory.

### Portal API Layer (`apps/portal/labs-service.ts`, `apps/portal/routes/labs.ts`)

- `GET /api/labs`, `GET /api/labs/:id`, `GET /api/me/progress`, and `GET /api/home`:
  - Omit the `class` field completely for capstone labs.
  - Always return `tags: []`.
  - Return `unlockedHintLevel: -1` on `GET /api/labs/:id`.
- `GET /api/labs/:id/hints`:
  - Returns `{ capstone: true, level: -1, levels: [] }` (zero hint entries, not even locked placeholders).
- `GET /api/labs/:id/hints/:level` and `POST /api/labs/:id/hints/:level`:
  - Levels `0` through `3` are unconditionally rejected with `403` (`code: "capstone_no_hints"`).
  - Level `4` (official post-solve writeup) is rejected with `403` (`code: "writeup_locked"`) until `progress.solvedAt` is set; after solve, it returns the contents of `writeup.md`.
- `GET /api/labs/:id/writeup` and `GET /api/labs/:id/community-writeups`:
  - Rejected with `403` (`code: "writeup_locked"`) for non-staff learners until the learner has solved the capstone. Time-based writeup unlocks do not apply to capstones.

### Lab Runtime Chrome (`apps/lab-shop/lab-router.ts`)

- When `spec.mode === 'capstone'`, the storefront header and chrome render neutral labels (`topicLabel: "Capstone Assessment"`, `difficulty: "Capstone"`) with zero vulnerability category tags.

---

## 3. Numeric Step-Counter Protocol

To give learners minimal feedback during multi-stage assessments without revealing stage names or structure, Try2AT implements a strict **numeric-only step-counter protocol**.

### Server-to-Server Step Reporting (`POST /api/internal/capstone-step`)

When a lab runtime verifies that a tenant genuinely achieved a milestone (never merely by visiting a landing page), it invokes `ctx.reportCapstoneStep(tenantId, stepIndex, totalSteps)`.

- **Runtime Deduplication:** `apps/lab-shop/lab-router.ts` tracks reported `stepIndex` values per tenant in memory and clears them automatically on tenant reset.
- **Authentication:** Requests are sent server-to-server to `POST /api/internal/capstone-step` (also available at `POST /api/labs/:id/steps`) with header `X-Internal-Key` verified in constant time via `requireInternalKey`.
- **Anti-Spoofing Guarantees:**
  - Missing `X-Internal-Key` returns `401` (`missing_internal_key`).
  - Invalid `X-Internal-Key` returns `403` (`invalid_internal_key`).
  - Learner or staff browser session cookies are never accepted on internal endpoints.
  - Strict Zod validation (`CapstoneStepRequestSchema`) enforces `0 <= stepIndex < totalSteps` and rejects unexpected fields.
  - Per-`(labId, uid)` rate limiting prevents flooding (`60 req / 60s`).
- **Isolation from Solve State (`INT-014`):** `recordCapstoneStep()` stores step counts in an isolated structure and **never** writes `progress.solvedAt`. Completing all steps only updates the counter (`3/3`); official completion still requires submitting the tenant's verified flag via `POST /api/labs/:id/submit`.
- **Idempotency:** Repeating the same `stepIndex` returns `{ recorded: false, duplicate: true }` and does not increment `completedCount`.

Request payload:

```json
{
  "uid": "u_alice",
  "labId": "ch01-capstone",
  "stepIndex": 0,
  "totalSteps": 3
}
```

Response payload:

```json
{
  "ok": true,
  "uid": "u_alice",
  "labId": "ch01-capstone",
  "completedCount": 1,
  "totalSteps": 3,
  "recorded": true,
  "duplicate": false
}
```

### Learner Step Counter Endpoint (`GET /api/labs/:id/steps`)

Authenticated learners (and the portal UI poller) query `GET /api/labs/:id/steps`.

Response payload:

```json
{
  "labId": "ch01-capstone",
  "completedCount": 1,
  "totalSteps": 3
}
```

**Strict Non-Leak Contract:** The response contains **only** `labId`, `completedCount`, and `totalSteps`. It never returns step titles, descriptions, indices, flags, or completion timestamps.

---

## 4. Prerequisite Gating, Chapter Progression & Staff Override

> **Off by default.** Every lab is open to every account, free accounts included. The rules below apply only when the Portal runs with `LAB_PROGRESSION=1`.

### Prerequisite & Chapter Unlock Rules (`computeLabLocks`)

1. **Within-Chapter Prerequisites:** If a lab declares `prerequisites: [...]` in `lab.yaml`, every visible prerequisite lab must be solved (`solvedAt` present) before the target lab unlocks. For `ch01-capstone`, learners complete all five Chapter 1 guided labs first.
2. **Cross-Chapter Gating:** Once a chapter includes one or more `mode: capstone` labs, all labs in subsequent chapters (`chapter > N`) remain locked until every capstone in earlier chapters is solved.
3. **Enforcement Across All Endpoints:** Calling `GET /api/labs/:id`, `POST /api/labs/:id/open`, `POST /api/labs/:id/launch`, `POST /api/labs/:id/submit`, `GET /api/labs/:id/steps`, or hint/note routes on a locked lab returns `403` with `code: "lab_locked"` and structured `requiredPrerequisites` / `requiredCapstones` metadata.

### Staff Override & Auditability

- Accounts with `role === 'staff'` automatically bypass prerequisite and chapter locks for testing and live classroom demonstrations.
- Staff can grant or revoke a per-learner unlock override for any gated lab or capstone:

```http
POST /api/admin/labs/:id/unlock-override
Content-Type: application/json

{
  "uid": "u_student",
  "unlocked": true
}
```

- Every override change writes an `admin_capstone_unlock_override` entry to the audit log recording the staff actor, target `labId`, `learnerUid`, and `unlocked` boolean.

### Completion Recognition

- Solving a capstone automatically issues a Capstone Completion Certificate (`pathId: "capstone-<labId>"`) in `GET /api/me/analytics` and unlocks the **Capstone Graduate** (`capstone-champion`) badge.

---

## 5. Capstone Authoring Checklist

Before submitting a new capstone lab PR, verify every item below:

- [ ] **Chain Architecture:** At least 3 distinct stages from the chapter's curriculum; each stage requires an output from the previous stage.
- [ ] **No Shortcut Analysis:** Document and verify that Stage 2 rejects requests without Stage 1's artifact, Stage 3 rejects requests without Stage 2's artifact, and normal user flows cannot reach the flag.
- [ ] **Tenant-Derived Secrets:** All intermediate tokens, paths, and target record IDs derive from `(secret, purpose, tenantId)`; `seed.ts` never calls `flagFor()` and contains zero hardcoded `FLAG{...}` strings.
- [ ] **Contract Compliance:** `lab.yaml` has `mode: capstone`, `tags: []`, valid `order`, valid existing `prerequisites`, and a unique `(chapter, order)` pair with no adjacent duplicate theme.
- [ ] **Zero-Spoiler Surface Audit:**
  - `brief.md` is concise, names only starting credentials and scope, and contains zero vulnerability class hints.
  - `hints.md` contains no `## L1`..`## L4` sections.
  - `writeup.md` explains the complete multi-stage reasoning chain and defensive remediation checklist.
  - Client HTML, route names, JSON keys, and headers leak no meta-spoilers about the assessment structure.
- [ ] **Server-Side Step Detection:** Each stage calls `ctx.reportCapstoneStep(tenant, stepIndex, totalSteps)` only after genuine milestone completion (not on page view) and resets cleanly on tenant reset.
- [ ] **Automated Verification:**
  - `verify.intended.ts` executes the entire multi-stage chain end-to-end and recovers `ctx.flag(userId)`.
  - `verify.negative.ts` asserts: anonymous/normal users cannot obtain the flag, skipping Stage 1 fails Stage 2, skipping Stage 2 fails Stage 3, and cross-tenant isolation holds.
  - `npm.cmd run verify`, `npm.cmd run check:flags`, `npm.cmd run typecheck`, and `npm.cmd test` all exit `0`.
