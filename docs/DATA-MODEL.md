# Try2AT Data Model & Storage Architecture (Schema v4)

> **Source of Truth in Code:** [`core/schema.ts`](../core/schema.ts), [`core/store.ts`](../core/store.ts), [`core/store-codec.ts`](../core/store-codec.ts), [`core/migrations.ts`](../core/migrations.ts), [`firestore.indexes.json`](../firestore.indexes.json), [`firestore.rules`](../firestore.rules).

## 1. Architectural Invariants

1. **Admin-SDK-Only Access Model:** Browser clients (`apps/web`) NEVER read or write Firestore directly. Every data access flows through the Portal API (`apps/portal`) via the `PortalStore` abstraction (`core/store.ts`) using Firebase Admin SDK.
2. **Defense-in-Depth Security Rules (`firestore.rules`):** All 16 root collections, the `progress/{progressId}/notes` subcollection, and the catch-all `/{document=**}` rule explicitly enforce `allow read, write: if false`. Unauthenticated clients, students, forged tokens, oversized writes, and client-side role injection attempts are all blocked at the Firestore perimeter.
3. **Strict Runtime Codecs (`DAT-011`, `DAT-014`):** Every Firestore read passes through Zod schemas (`parseDoc` / `parseDocList` in `core/store-codec.ts`). Malformed documents are logged and dropped gracefully instead of crashing requests. Every write is validated and stripped of `undefined` fields via `serializeDoc`.
4. **Centralized Collection Names & Document Paths (`DAT-005`, `DAT-012`, `DAT-013`):** Collection identifiers live exclusively in `C` / `ROOT_COLLECTIONS`, composite IDs in `progressDocId` / `bookmarkDocId` / `certificateDocId`, and document paths in `docPath.*` inside `core/schema.ts`.
5. **Unified Timestamps (`DAT-015`):** All timestamps across all documents use canonical **Unix epoch milliseconds (UTC `number` / `TimestampMs`)**, normalized via `nowMs()` / `normalizeTimestamp()`. The sole exception is `rate.expireAt`, which stores a Firestore `Timestamp` (`Date`) as required by Firestore TTL deletion policies.

---

## 2. What We NEVER Store (`DAT-009`)

| Excluded Data                               | Rationale                                                                                                                                                                                                                                                                     |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Expected Lab Flags (`FLAG{...}`)**        | Flags are NEVER stored in Firestore, seed files, repos, or caches. They are derived on demand via `flagFor(labSecret(MASTER_SECRET, labId), uid)` (`core/crypto.ts`).                                                                                                         |
| **Plaintext Passwords**                     | Password authentication is delegated to Firebase Auth; the Portal never receives, hashes, or persists user passwords.                                                                                                                                                         |
| **Plaintext API Tokens (`try2at_*`)**       | Shown exactly once at creation; only `tokenHash = sha256(token)` and display `prefix` are stored in `api_tokens`.                                                                                                                                                             |
| **Raw Client IP Addresses**                 | Only salted SHA-256 hashes (`ipHash`) are stored on `sessions` for abuse diagnostics without storing raw PII IPs.                                                                                                                                                             |
| **Client-Writable Role Authority**          | Authoritative RBAC claims live in Firebase Auth Custom Claims (`request.auth.token.role`) set via Admin SDK (`syncUserRoleClaim`). `users.role` is a server-managed mirror; clients cannot write to `users` directly and `PATCH /api/me` strips `role`, `disabled`, and `xp`. |
| **Lab Catalog Source of Truth (`DAT-003`)** | Lab metadata lives in `labs/<id>/lab.yaml` + `data/health.json` rather than duplicating truth in Firestore. Unpublished/unverified labs are filtered server-side by `LabsService.visible()`.                                                                                  |
| **Unnecessary PII**                         | No phone numbers, government IDs, street addresses, or payment card numbers are collected.                                                                                                                                                                                    |

---

## 3. Collections & Document Schemas (Schema v4)

### Summary of All 16 Root Collections + 1 Subcollection

| #   | Collection            | Document ID                           | Primary Fields & Rationale                                                                                                                                                                                                                                                                                                                                          |
| --- | --------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `users`               | `{uid}`                               | `id`, `name`, `role` (server mirror), `createdAt` (immutable), `lastLoginAt`, `disabled?`, `invitedBy?`, `rulesAcceptedAt?`, `rulesVersion?`, `handle?`, `handleLower?` (case-insensitive uniqueness), `bio?`, `avatarUrl?`, `country?`, `organization?`, `xp?`, `leaderboardOptIn?`, `showOnLeaderboard?`, `preferredDifficulty?`, `socialLinks?`, `preferences?`. |
| 2   | `progress`            | `{uid}_{labId}` (`progressDocId`)     | `uid`, `labId`, `updatedAt`, `firstOpenAt?`, `lastActivityAt?`, `activeMinutes`, `wrongSubmits`, `solvedAt?`. Composite ID enables O(1) direct reads and short security rules (`DAT-005`). Supports both standard labs and capstones.                                                                                                                               |
| 2a  | `progress/{id}/notes` | Auto ID                               | `text` (1..4000 chars), `ts` (`TimestampMs`). Learner "what I tried" reflection notes; >=3 lines unlocks Hint Level 3.                                                                                                                                                                                                                                              |
| 3   | `submissions`         | Auto ID                               | `uid`, `labId`, `value`, `correct`, `ts`, `createdAt`, `mismatchReason?` (`other_user`\|`wrong_lab`), `matchedLabId?`. Immutable submission audit log subject to retention pruning (`DAT-054`).                                                                                                                                                                     |
| 4   | `reviewQueue`         | Auto ID                               | `uid`, `labId`, `value`, `ownerUid`, `ts`. Staff-only anti-sharing review queue when a learner submits another learner's flag.                                                                                                                                                                                                                                      |
| 5   | `events`              | Auto ID                               | `uid`, `type` (`login`\|`launch`\|`solve`), `labId?`, `provider?`, `ts`. Activity timeline & heatmap telemetry (`solve` recorded only on first solve).                                                                                                                                                                                                              |
| 6   | `audit_logs`          | Auto ID                               | `uid`, `action`, `targetId?`, `metadata?`, `createdAt`. Security & administrative audit trail (role updates, disables, deletions, logout-all, rules acceptance).                                                                                                                                                                                                    |
| 7   | `identities`          | `{provider}_{firebaseUid}`            | `userId`, `ts`. Maps federated Firebase Auth identities (`google.com`, `github.com`, `facebook.com`, `password`) to canonical Try2AT `uid`.                                                                                                                                                                                                                         |
| 8   | `inviteClaims`        | `sha256(code)`                        | `identity`, `ts`. Atomic single-use invite lock written inside a Firestore transaction to prevent race-condition double redemption.                                                                                                                                                                                                                                 |
| 9   | `rate`                | `{scope}_{key}`                       | `start`, `n`, `expireAt` (TTL `Timestamp`). Transactional sliding-window rate-limit counters (`login_*`, `social_*`, `register_*`, `pwreset_*`, `submit_*`).                                                                                                                                                                                                        |
| 10  | `meta`                | `schema`                              | `version` (`4`), `collections` (`ROOT_COLLECTIONS`), `createdAt`, `updatedAt`, `appliedMigrations[]`. Tracks schema version and applied migration history per environment (`DAT-052`).                                                                                                                                                                              |
| 11  | `invites`             | `{code}`                              | `code`, `uid`, `name`, `role`, `expiresAt?`, `revoked?`, `singleUse?`, `usedAt?`, `usedBy?`, `createdAt`, `createdBy`. Staff-issued invite codes with TTL and revocation.                                                                                                                                                                                           |
| 12  | `bookmarks`           | `{uid}_{labId}` (`bookmarkDocId`)     | `uid`, `labId`, `createdAt`. Learner saved labs.                                                                                                                                                                                                                                                                                                                    |
| 13  | `certificates`        | `{uid}_{pathId}` (`certificateDocId`) | `id` (`T2A-...`), `uid`, `pathId`, `pathTitle`, `issuedAt`, `solvedLabIds[]`. Server-issued completion credentials verifiable at `/verify/{id}`.                                                                                                                                                                                                                    |
| 14  | `api_tokens`          | `{tokenId}`                           | `id`, `uid`, `name`, `prefix`, `tokenHash` (SHA-256), `scopes[]`, `createdAt`, `lastUsedAt?`, `expiresAt?`, `revoked`, `revokedAt?`. Personal Bearer tokens (`try2at_*`).                                                                                                                                                                                           |
| 15  | `sessions`            | `{sessionId}`                         | `id`, `uid`, `userAgent?`, `ipHash?`, `createdAt`, `lastSeenAt`, `expiresAt?`, `revoked`, `revokedAt?`. Server-tracked sessions enabling immediate revocation & login history.                                                                                                                                                                                      |
| 16  | `seasons`             | `{seasonId}`                          | `id`, `title`, `startsAt`, `endsAt`, `active`. Competitive leaderboard seasons.                                                                                                                                                                                                                                                                                     |

---

## 4. Application Queries & Index Matrix (`DAT-048`, `DAT-049`, `DAT-050`)

All composite indexes and field overrides are declared in [`firestore.indexes.json`](../firestore.indexes.json) and deployed via CLI (never hand-clicked in Console):

```powershell
firebase deploy --only firestore:indexes --project <PROJECT_ID>
```

| Collection     | Query Pattern                                                                                                    | Used By Endpoint / Page                                                             | Required Index (`firestore.indexes.json`)                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`        | `where('handleLower', '==', norm).limit(1)`                                                                      | `PATCH /api/me`, `GET /api/public/users/:handle` (`/u/:handle`, `/account`)         | Single-field override: `users.handleLower` ASC                                                                                                       |
| `users`        | `where('handle', '==', raw).limit(1)`                                                                            | Legacy handle lookup fallback                                                       | Single-field override: `users.handle` ASC                                                                                                            |
| `users`        | `where('leaderboardOptIn', '==', true).orderBy('xp', 'desc')`                                                    | `GET /api/leaderboard` (`/leaderboard`)                                             | Composite: `(leaderboardOptIn ASC, xp DESC)`                                                                                                         |
| `progress`     | `where('uid', '==', uid)` / `orderBy('solvedAt'\|'updatedAt', 'desc')`                                           | `GET /api/me/progress`, `GET /api/me/analytics`, `exportUserData`, `deleteUserData` | Composite: `(uid ASC, solvedAt DESC)`, `(uid ASC, updatedAt DESC)`                                                                                   |
| `progress`     | `where('labId', '==', labId).orderBy('solvedAt', 'desc')`                                                        | First-blood & per-lab admin stats (`/admin`)                                        | Composite: `(labId ASC, solvedAt DESC)`                                                                                                              |
| `submissions`  | `where('uid', '==', uid)` / `where('labId', '==', labId)` / `orderBy('ts', 'desc')`                              | `GET /api/staff/submissions`, `GET /api/admin/users/:uid`, `GET /api/me/analytics`  | Composite: `(uid ASC, ts DESC)`, `(labId ASC, ts DESC)`, `(uid ASC, labId ASC, ts DESC)`, `(uid ASC, createdAt DESC)`, `(labId ASC, createdAt DESC)` |
| `submissions`  | `where('ts', '<', cutoff)`                                                                                       | `npm run db -- prune` (`DAT-054`)                                                   | Automatic single-field index on `ts`                                                                                                                 |
| `events`       | `where('uid', '==', uid).orderBy('ts', 'desc')` / `where('type', '==', t).orderBy('ts', 'desc')`                 | `GET /api/me/activity`, `GET /api/me/security`, `GET /api/staff/events`             | Composite: `(uid ASC, ts DESC)`, `(type ASC, ts DESC)`                                                                                               |
| `audit_logs`   | `where('uid', '==', uid).orderBy('createdAt', 'desc')` / `where('action', '==', a).orderBy('createdAt', 'desc')` | Security & admin audit trail queries                                                | Composite: `(uid ASC, createdAt DESC)`, `(action ASC, createdAt DESC)`                                                                               |
| `bookmarks`    | `where('uid', '==', uid).orderBy('createdAt', 'desc')`                                                           | `GET /api/bookmarks`, `GET /api/me/analytics`                                       | Composite: `(uid ASC, createdAt DESC)`                                                                                                               |
| `certificates` | `where('uid', '==', uid).orderBy('issuedAt', 'desc')` / `where('id', '==', certId)`                              | `GET /api/me/analytics`, `GET /api/public/certificates/:id` (`/verify/:id`)         | Composite: `(uid ASC, issuedAt DESC)` + automatic single-field on `id`                                                                               |
| `api_tokens`   | `where('tokenHash', '==', hash).limit(1)`                                                                        | `requireAuth` Bearer token verification                                             | Single-field override: `api_tokens.tokenHash` ASC                                                                                                    |
| `api_tokens`   | `where('uid', '==', uid).where('revoked', '==', false).orderBy('createdAt', 'desc')`                             | `GET /api/me/tokens` (`/account`)                                                   | Composite: `(uid ASC, revoked ASC, createdAt DESC)`                                                                                                  |
| `sessions`     | `where('uid', '==', uid).where('revoked', '==', false).orderBy('lastSeenAt', 'desc')`                            | `GET /api/me/sessions`, `POST /api/logout-all`                                      | Composite: `(uid ASC, revoked ASC, lastSeenAt DESC)`                                                                                                 |
| `rate`         | `where('expireAt', '<', now)` + Firestore TTL                                                                    | `npm run db -- prune` & automatic TTL cleanup                                       | Field override: `rate.expireAt` (`ttl: true`)                                                                                                        |

---

## 5. Migrations, Retention & Operations (`DAT-051`..`DAT-055`)

### CLI Operations (`cli/db.ts`)

```powershell
# Initialize or update meta/schema (idempotent)
npm.cmd run db -- init

# Inspect schema version, applied migrations, and document counts across all 16 collections
npm.cmd run db -- stats

# Preview pending schema migrations without writing (DAT-051 / DAT-052)
npm.cmd run db -- migrate --dry-run

# Apply pending idempotent schema migrations and record them in meta/schema
npm.cmd run db -- migrate

# Preview expired rate counters & submissions older than 90 days (DAT-054)
npm.cmd run db -- prune --days 90 --dry-run

# Execute retention cleanup
npm.cmd run db -- prune --days 90

# Export complete GDPR archive for a single user across all collections (DAT-055)
npm.cmd run db -- export-user <uid> --out exports/user-<uid>.json

# List or remove synthetic test/E2E documents
npm.cmd run db -- purge-test
npm.cmd run db -- purge-test --yes
```

### Schema Change Procedure (`DAT-053`)

Whenever a document shape or collection changes:

1. **Types & Paths:** Update `core/schema.ts` (bump `SCHEMA_VERSION` if breaking/structural, add `C` / `ROOT_COLLECTIONS` / `docPath.*`) and `core/store.ts`.
2. **Codecs:** Update strict Zod schemas in `core/store-codec.ts` and add unit tests in `core/data-model.test.ts` and `core/store-codec.test.ts`.
3. **Migration:** Add an idempotent step to `MIGRATIONS` in `core/migrations.ts` and verify running it twice yields identical state.
4. **Indexes:** Add any new composite index or TTL override to `firestore.indexes.json` and deploy with `firebase deploy --only firestore:indexes`.
5. **Security Rules:** Request `firestore-rules-author` to update `firestore.rules` for any new collection/subcollection and validate with emulator rules tests.
6. **Documentation:** Update this file (`docs/DATA-MODEL.md`) and `docs/runbooks/BACKUP-RESTORE.md`.
7. **Rollout:** Run `npm.cmd run db -- migrate --dry-run` in staging -> apply -> verify `npm.cmd run db -- stats` -> repeat in production.
