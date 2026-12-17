# Try2AT Anti-Cheat Architecture, Academic Integrity & Staff Review SOP

> Covers logging, per-user rate limits, cross-user & anomaly signals, uid-derived targets, writeup gating, honor code, and human-in-the-loop review procedures (`CHT-001`..`CHT-040`).

---

## 1. Core Principles (Non-Negotiable)

1. **Human-in-the-loop only — ZERO automatic punishment (`CHT-033`):**
   The platform **never** auto-bans, auto-disables accounts, revokes active sessions, deducts XP, or rejects a learner's own valid flag based on anomaly signals. All signals are advisory inputs for instructor review.
2. **Neutral, non-accusatory language everywhere (`CHT-034`):**
   Every API field, queue summary, and UI label describes objective technical observations (e.g., `"Flag match across accounts — needs verification"`), never accusatory terms (`cheater`, `cheating`, `banned`, `guilty`, etc.).
3. **Silent detection on flag submission (`CHT-014`):**
   Submitting another learner's flag or a flag from a different lab returns the exact same generic `{ correct: false, solved: false }` payload as any wrong guess, preventing oracle probing.
4. **Prevention by architecture first (`CHT-021`..`CHT-026`):**
   Every learner receives cryptographically unique per-user flags (`flagFor`) and per-user derived lab targets (`deriveInternalPath`, `deriveApiKey`, `deriveVictimRecordId`, `deriveHiddenAdminEndpoint`) so verbatim copy-pasting of answers or exploit URLs from a classmate fails by design.

---

## 2. Audit Telemetry & Retention Policy (`CHT-001`..`CHT-006`)

| Event Stream                                   | Recorded Fields                                                                     | Retention Policy                                                                      |
| ---------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Flag submissions (`submissions`)               | `uid`, `labId`, `value`, `correct`, `ts`, internal `mismatchReason`, `matchedLabId` | Retained 180 days (pruned via `store.pruneOldSubmissions`) matching `docs/PRIVACY.md` |
| Hint unlocks (`audit_logs` + `hintHistory`)    | `uid`, `labId`, `level`, `reason`, `ts`                                             | Retained for cohort duration (max 180 days)                                           |
| First lab open (`progress.firstOpenAt`)        | Immutable first-open epoch ms                                                       | Retained with learner progress until account deletion                                 |
| Real active time (`progress.activeMinutes`)    | Bounded server-side accumulation (idle gap capped at 5 min)                         | Retained with learner progress                                                        |
| Login & session history (`sessions`, `events`) | `uid`, `userAgent`, hashed IP (`ipHash`), `createdAt`, `lastSeenAt`                 | Active sessions revocable anytime; logs pruned per privacy policy                     |

---

## 3. Per-User Rate Limiting (`CHT-007`..`CHT-011`)

Classrooms routinely share one NAT public IP. All lab interaction limits are keyed **per authenticated user (`uid`)**, never by shared classroom IP, so classmates never throttle one another (`CHT-008`):

| Endpoint / Action                                        | Rate Limit Key           | Quota       | Window    | Exceeded Response                       |
| -------------------------------------------------------- | ------------------------ | ----------- | --------- | --------------------------------------- |
| Flag submission (`POST /api/labs/:id/submit`)            | `submit_${uid}_${labId}` | 10 requests | 5 minutes | `429` + `Retry-After` + `X-RateLimit-*` |
| Lab reset (`POST /api/labs/:id/reset`)                   | `reset_${uid}_${labId}`  | 5 requests  | 5 minutes | `429` + `Retry-After`                   |
| Lab open / launch (`POST /api/labs/:id/open`, `/launch`) | `launch_${uid}_${labId}` | 30 requests | 5 minutes | `429` + `Retry-After`                   |
| Reflection notes (`POST/PUT/PATCH /api/labs/:id/notes`)  | `note_${uid}_${labId}`   | 20 requests | 5 minutes | `429` + `Retry-After`                   |

---

## 4. Detection Signals & Consolidation (`CHT-012`..`CHT-020`)

Implemented in `apps/portal/anti-cheat.ts`:

| Signal Type                       | Trigger Condition                                                                                             | Neutral Summary                                                             | Queue Behavior                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------- |
| `cross_user_flag`                 | Submitted flag matches another user's valid flag for the same lab (`ownerUid`)                                | `Flag match across accounts — needs verification`                           | Queued silently into `reviewQueue`              |
| `wrong_lab` (submission metadata) | Submitted flag matches the same learner's flag from a different lab (`matchedLabId`)                          | Logged on `submissions` only                                                | Silent wrong response; no accusation            |
| `zero_activity_solve`             | Solved on first attempt with `activeMinutes === 0` and `< 10s` after open (or no prior activity)              | `Solved without recorded lab activity — needs verification`                 | Soft signal; queued when lab was opened         |
| `fast_solve`                      | Solve elapsed time `< max(10s, 20% of empirical lab median)` (uses empirical median once `>= 3` solves exist) | `Solve time significantly below lab median — needs verification`            | Soft signal; queued when lab was opened         |
| `submission_burst`                | `>= 5` flag submissions within 10 seconds                                                                     | `High-frequency submission burst — needs verification`                      | Recorded in staff anti-cheat signals telemetry  |
| `identical_wrong_sequence`        | `>= 3` identical wrong non-empty attempts in the same order across two accounts on the same lab               | `Identical sequence of wrong attempts across accounts — needs verification` | Soft signal consolidated into `reviewQueue`     |
| `shared_session_context`          | `>= 2` accounts active on identical `(ipHash, userAgent)` within 15 minutes                                   | `Multiple accounts observed on shared browser context — needs verification` | Surfaced in `GET /api/admin/anti-cheat/signals` |

### Signal Aggregation (`CHT-020`)

When multiple signals fire for the same `(uid, labId)` while an item is still `pending`, `store.upsertReview` merges them into **one** review queue entry with an appended `signals[]` array rather than flooding the staff dashboard with duplicate rows.

---

## 5. Academic Integrity Policy: Collaboration vs. Answer Sharing (`CHT-031`, `CHT-035`)

### Allowed (Encouraged Group Learning)

- Explaining security concepts, HTTP behavior, or how to use DevTools / proxy tools.
- Discussing hypotheses ("Have you checked what headers come back on `/`?") without giving the final flag or exact copy-paste exploit payload.
- Working side-by-side on separate accounts and verifying your own findings independently.

### Not Allowed (Violates Integrity Policy)

- Copying or pasting another learner's `FLAG{<hex>}` string.
- Sharing a turnkey exploit script or exact target payload to bypass understanding.
- Logging into another learner's account to solve labs on their behalf.

### Signal Triage Guide: Group Study vs. Answer Sharing (`CHT-035`)

| Observed Pattern                                                                                                           | Likely Legitimate Group Study                      | Needs Direct Follow-Up                                                   |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------ |
| Same classroom IP, different devices, independent solve times                                                              | Very likely legitimate classroom/study group       | No action needed                                                         |
| Two learners accidentally used the same shared lab PC (`shared_session_context` once) and submitted each other's flag once | Common accidental copy-paste on shared workstation | Ask learners briefly; mark `dismissed` with note if confirmed accidental |
| Repeated `cross_user_flag` across multiple labs + `zero_activity_solve` + `identical_wrong_sequence`                       | Unlikely accidental                                | Schedule a supportive 1-on-1 walkthrough check                           |
| Very fast solve (`fast_solve`) by a learner who solved similar labs legitimately or re-ran after reset                     | Often prior experience or practice                 | Review submission & active history; mark `reviewed` or `dismissed`       |

---

## 6. Staff Review Standard Operating Procedure (`CHT-032`)

Staff access the queue via `GET /api/admin/suspicious` or `GET /api/staff/reviews` (strictly `403` for students).

1. **Inspect full context first:** Check learner progress (`GET /api/admin/users/:uid`), reflection notes, hint history, and recent submissions before forming any opinion.
2. **Talk before concluding:** Reach out privately with neutral framing (_"We noticed a flag from another account was submitted on lab X — could you walk through how you approached this lab?"_).
3. **Resolve the queue item with an explicit status & neutral note:**
   - Endpoint: `PATCH /api/admin/suspicious/:id` or `POST /api/staff/reviews/:id/resolve`
   - Allowed statuses:
     - `dismissed` — verified benign (e.g., shared classroom workstation or accidental paste).
     - `reviewed` — checked and noted; no further action required.
     - `confirmed` — confirmed integrity issue after human conversation; follow institutional coaching/redo policy.
   - Every resolution records `resolvedBy`, `resolvedAt`, `resolutionNote`, and writes an immutable `review_resolved` entry in `audit_logs`.
4. **Graduated educational response (human-decided only):**
   - Level 1: Coaching conversation + reset of the affected lab so the learner completes it independently.
   - Level 2 (repeated confirmed incidents): Supervised walkthrough verification with instructor.
   - Level 3: Institutional academic policy review (never automated by software).

---

## 7. Per-User Derived Targets Audit (`CHT-021`..`CHT-026`)

`core/crypto.ts` provides four deterministic HMAC derivation helpers keyed by `(labSecret, userId)`:

- `deriveInternalPath(secret, userId, prefix)` (`CHT-021`)
- `deriveApiKey(secret, userId, prefix)` (`CHT-022`)
- `deriveVictimRecordId(secret, userId, label, min, max)` (`CHT-023`)
- `deriveHiddenAdminEndpoint(secret, userId, namespace)` (`CHT-024`)

Every new lab introducing hidden paths, internal API keys, victim IDs, or hidden admin endpoints must derive those per-tenant targets via `core/crypto.ts` and include a cross-tenant verification test proving that User A's target value/payload does not unlock User B's flag (`CHT-039`, `CHT-040`). Existing introductory Chapter 1 labs (`ch01-orders-idor`, `ch01-admin-access`, `ch01-checkout-workflow`, `ch01-info-errors`, `ch05-api-docs`) all isolate per-user SQLite state and compute unique per-user flags via `flagFor(secret, userId)`; future intermediate/advanced labs with hidden identifiers adopt the `derive*` primitives directly.
