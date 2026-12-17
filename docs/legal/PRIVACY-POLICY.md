# Try2AT Privacy Policy & Data Minimization Inventory

This policy specifies every personal data field stored in **Try2AT Schema v4**, why each field is required, who can access it, cookie usage, and applicable legal obligations (`LEG-001`, `LEG-002`, `LEG-010`, `LEG-032`).

Public learner-facing page: [`/privacy`](../../apps/web/app/privacy/page.tsx).

---

## 1. Data Minimization Audit (`LEG-001`, `LEG-002`)

Try2AT collects strictly the minimum learning telemetry required to authenticate accounts, run isolated labs, verify dynamic per-user flags, and display personal progress. No advertising identifiers, device fingerprints, payment card details, government IDs, or unused profile attributes are collected.

### Schema v4 Personal Data Inventory

| Collection     | Stored Fields                                                                                                                                                                           | Purpose                                                                                           | Storage Location                   | Minimization Status                        |
| :------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------ | :--------------------------------- | :----------------------------------------- |
| `users`        | `id`, `name`, `role`, `handle` (optional), `bio` (optional), `avatarUrl` (optional), `showOnLeaderboard`, `weeklyGoalLabs`, `bookmarks`, `rulesAcceptedAt`, `rulesVersion`, `createdAt` | Account identity, opt-in leaderboard visibility, learning preferences, rules compliance timestamp | `PortalStore` (Firestore / Memory) | Audited — zero unused fields               |
| `identities`   | `providerKey` (`google:<sub\>`, `github:<sub\>`, `email:<uid\>`), `uid`                                                                                                                 | Federated sign-in mapping without storing raw OAuth access tokens                                 | `PortalStore`                      | Audited — provider subject ID only         |
| `sessions`     | `sid`, `uid`, `createdAt`, `expiresAt`, `userAgent` (truncated)                                                                                                                         | Active session revocation and security visibility in `/profile`                                   | `PortalStore`                      | Audited — auto-expires via TTL             |
| `apiTokens`    | `id`, `uid`, `label`, `tokenHash` (SHA-256), `createdAt`, `lastUsedAt`                                                                                                                  | Optional CLI/automation access; raw tokens are never stored                                       | `PortalStore`                      | Audited — hash only                        |
| `progress`     | `uid`, `labId`, `firstOpenAt`, `solvedAt`, `activeMinutes`, `hintsUnlocked`                                                                                                             | Personal progress tracking, streaks, analytics, and writeup unlock windows                        | `PortalStore`                      | Audited                                    |
| `notes`        | `uid`, `labId`, `text`, `createdAt`                                                                                                                                                     | Learner reflection notes tied to progressive hints (`L0–L4`)                                      | `PortalStore`                      | Audited — subject to retention purge       |
| `submissions`  | `uid`, `labId`, `ok`, `ts`, `flagFingerprint` (non-reversible)                                                                                                                          | Flag verification rate-limiting and academic integrity signals                                    | `PortalStore`                      | Audited — raw secret flags never persisted |
| `events`       | `uid`, `type`, `labId`, `ts`                                                                                                                                                            | Activity heatmap (84-day window) and learning velocity analytics                                  | `PortalStore`                      | Audited — subject to retention purge       |
| `certificates` | `certId`, `uid`, `pathId`, `issuedAt`, `recipientName`                                                                                                                                  | Verifiable Learning Path completion credentials (`/verify/[certId]`)                              | `PortalStore`                      | Audited                                    |
| `auditLogs`    | `actorUid`, `action`, `target`, `ts`, `meta`                                                                                                                                            | Security accountability for staff actions and compliance records                                  | `PortalStore`                      | Audited — zero passwords or secrets        |

### Removed / Rejected Fields (`LEG-002`)

- Raw IP addresses are **not** stored in user profiles or long-term analytics (only ephemeral hashed/keyed rate-limit buckets with automatic expiration).
- Third-party OAuth refresh tokens, phone numbers, home addresses, and dates of birth are **never** requested or persisted.

---

## 2. Who Can View Learner Data (`LEG-010`)

Transparency regarding data visibility is displayed both in this policy and directly in the learner UI (`/privacy` and `/rules`):

| Role                                     | What They Can View                                                                                                                                                                        | What They Cannot View                                                                      |
| :--------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| **Learner (Self)**                       | All own profile fields, progress, notes, submissions, active sessions, certificates, and full JSON export (`GET /api/me/export`)                                                          | Any other learner's private notes, submissions, sessions, or lab tenant SQLite database    |
| **Instructor / Staff (`role: 'staff'`)** | Cohort learner profiles, lab progress, **reflection notes**, **flag submission history**, **rules acceptance timestamps**, and academic integrity signals via `/admin`                    | Plaintext passwords (managed by Firebase Auth), raw API tokens, or other staff credentials |
| **Public Visitors (Unauthenticated)**    | Only information the learner explicitly opts into publishing: `/u/[handle]` (when public handle is set), `/leaderboard` (strictly opt-in via `showOnLeaderboard`), and `/verify/[certId]` | Email addresses, reflection notes, submission logs, or unshared profile details            |

---

## 3. Cookie & Storage Disclosure

Try2AT uses **strictly essential cookies only**:

- `psess` (`HttpOnly`, `SameSite=Lax`, `Secure` in production): Signed session cookie used solely to authenticate requests between `apps/web` and `apps/portal`.
- Per-lab tenant session cookie (`HttpOnly`, `SameSite=Lax`): Scoped to the lab origin to bind requests to the learner's isolated Class A SQLite tenant.
- **Zero advertising, cross-site tracking, or third-party behavioral analytics cookies** are set anywhere in Try2AT.
- Theme preference (`dark`/`light`) is stored locally in browser `localStorage` and never sent to third parties.

---

## 4. Applicable Legal Obligations Analysis (`LEG-032`)

| Deployment Context                      | Applicable Legal Frameworks & Obligations                                                                                                | Try2AT Built-In Controls                                                                                                                                                                                                                             |
| :-------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Internal Team / University Cohort**   | Institutional data protection policy, Vietnam Personal Data Protection Decree (13/2023/ND-CP) / FERPA-aligned educational record hygiene | Minimal schema, instructor access disclosure (`LEG-010`), rules acceptance audit log (`LEG-018`), self-service export & deletion                                                                                                                     |
| **Public / External Commercial Cohort** | GDPR (EU/EEA learners), CCPA/CPRA (California learners), Vietnam PDPD (13/2023/ND-CP)                                                    | Explicit privacy notice (`/privacy`), strictly essential cookies only, data portability (`GET /api/me/export`), right to erasure (`DELETE /api/me`), 72-hour breach notification protocol ([DATA-RETENTION-AND-GDPR.md](DATA-RETENTION-AND-GDPR.md)) |
