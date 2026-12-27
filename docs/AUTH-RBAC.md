# Try2AT Authentication, Invites, Sessions & RBAC Architecture

> **Source of Truth in Code:** [`core/firebase.ts`](../core/firebase.ts), [`core/identity.ts`](../core/identity.ts), [`apps/portal/http.ts`](../apps/portal/http.ts), [`apps/portal/routes/auth.ts`](../apps/portal/routes/auth.ts), [`apps/portal/routes/admin.ts`](../apps/portal/routes/admin.ts), [`cli/role.ts`](../cli/role.ts), [`apps/web/middleware.ts`](../apps/web/middleware.ts).

---

## 1. Authentication Model & Decisions (`AUT-001`..`AUT-018`)

### Supported Sign-In Modes

- **Invite-Only Classroom Mode (Default for Cohort Deployments):** `OPEN_SIGNUP=0`, `CODE_LOGIN=0` (or `1` for access-code testing). Learners authenticate via Firebase Auth (Email/Password or enabled OAuth providers) and bind their identity once using a staff-issued invite code (`POST /api/auth/social`). Unused Firebase Auth providers MUST be disabled in Firebase Console (`AUT-003`).
- **Commercial / Self-Serve Mode:** `OPEN_SIGNUP=1` allows immediate learner onboarding via Firebase Auth or quick registration (`POST /api/register`) while preserving staff invite codes and custom-claims RBAC.
- **Client SDK Isolation (`AUT-004`, `AUT-007`):** `apps/web/lib/firebase.ts` connects to the Auth Emulator when `NEXT_PUBLIC_AUTH_EMULATOR` is set and production Firebase otherwise. In invite-only mode, `POST /api/auth/social` rejects any unlinked identity with `403 invite_required` before issuing a session cookie.

### Password Policy & Anti-Enumeration (`AUT-005`, `AUT-006`, `AUT-010`, `AUT-011`, `AUT-053`, `AUT-054`)

- **Password Policy (`validatePasswordPolicy`):** Minimum 8 characters, maximum 128 characters, containing at least one letter and one digit.
- **Anti-Brute-Force Rate Limiting:**
  - `POST /api/login`: max 10 attempts / 5 min per IP (`login_<ip>`).
  - `POST /api/auth/social`: max 20 attempts / 5 min per IP (`social_<ip>`).
  - `POST /api/register`: max 20 attempts / 5 min per IP (`register_<ip>`).
  - `POST /api/auth/password-reset`: max 5 / 15 min per IP AND max 3 / 15 min per normalized email hash (`AUT-054`).
  - Firebase Auth Identity Platform brute-force protection enabled at the project level (`AUT-006`).
- **Non-Leaking Errors (`AUT-011`, `AUT-053`):**
  - Wrong email vs wrong password both return the identical human-readable error (`Invalid email or password. Check your credentials and try again.`).
  - Missing, expired, revoked, or already-consumed invite codes all return the identical `401 { code: "invalid_invite", error: "Mã mời không hợp lệ." }` using constant-time comparison (`safeEqual`).
  - Password reset (`POST /api/auth/password-reset` and `LoginPanel.tsx`) returns the identical generic confirmation whether or not the email exists.
- **Open-Redirect Prevention (`AUT-015`, `AUT-016`):**
  - `validateRedirectPath()` (and matching guards in `apps/web/middleware.ts` and `LoginPanel.tsx`) accepts ONLY single-leading-slash relative paths (`/labs/...`) and rejects external URLs (`https://...`), protocol-relative (`//evil.com`), backslashes (`/\evil.com`), control characters, and `/login` redirect loops.

---

## 2. Session Cookie, Token & CSRF Security (`AUT-019`..`AUT-028`)

### Session Cookie (`psess`)

- **Format:** HMAC-SHA256 signed payload `{ uid, sid, exp }` via `core/crypto.ts#sign()` / `verify()`.
- **Attributes (`AUT-025`):** `HttpOnly; Path=/; SameSite=Lax; Max-Age=86400` (+ `; Secure` when `NODE_ENV=production`).
- **Session Lifetime (`AUT-026`):** **24 hours (86,400 seconds)** — long enough to finish multi-stage labs without interruption, short enough to bound exposure on shared lab machines.
- **Server-Side Revocation (`AUT-023`, `AUT-024`, `AUT-056`):**
  - Every login creates a record in `sessions/{sid}` with hashed IP (`ipHash`), `userAgent`, `createdAt`, `lastSeenAt`, `expiresAt`, and `revoked: false`.
  - `requireAuth` checks both cryptographic signature AND live `sessions` revocation state on every request.
  - `POST /api/logout` revokes the current session and clears `psess` (`Max-Age=0`).
  - `POST /api/logout-all` revokes ALL sessions for the user, calls `revokeUserTokens(uid)` (Firebase Admin `revokeRefreshTokens`), clears `psess`, and logs `logout_all_devices` to `audit_logs`.
  - `POST /api/me/sessions/revoke-others` revokes every other active session and calls `revokeUserTokens(uid)` (triggered after password changes per `AUT-056`).
- **Firebase ID Token Verification (`AUT-019`):** `firebaseVerifier()` verifies ID tokens with `checkRevoked = true`, immediately rejecting tokens whose refresh tokens were revoked.
- **No Unauthenticated Flash (`AUT-027`, `AUT-028`):** `apps/web/middleware.ts` checks `psess` presence at the Next.js edge before rendering protected routes (`/`, `/home`, `/lab/*`, `/labs/*`, `/progress/*`, `/leaderboard/*`, `/profile/*`, `/account/*`, `/admin/*`, `/staff/*`, `/paths/*`) and redirects to `/login?next=<path>`.

### Personal API Tokens (`try2at_*`)

- Stored as SHA-256 hash (`api_tokens.tokenHash`); plaintext is shown once at creation.
- Authenticated via `Authorization: Bearer try2at_<32-hex>`. Never falls back to session cookies when an `Authorization: Bearer` header is supplied.
- Revoked or expired tokens immediately return `401 invalid_token`.

### Strict CSRF & Origin Protection (`apps/portal/http.ts`)

- All state-changing `/api/*` requests (`POST`, `PUT`, `PATCH`, `DELETE`) MUST include `X-Requested-With: fetch` (unless authenticated via `Authorization: Bearer try2at_*`).
- If `Origin` is present, it MUST exactly match `cfg.webOrigin` (blocking cross-site origins and `Origin: null`).
- If `Origin` is absent and `Referer` is present, the parsed `Referer` origin MUST exactly match `cfg.webOrigin`.

---

## 3. RBAC Roles & Custom Claims (`AUT-029`..`AUT-039`)

### Role Definitions (`AUT-029`)

Try2AT enforces a strict two-tier portal role model mapped cleanly to Firebase Auth Custom Claims:

| Portal Role (`PortalStore`) | Firebase Custom Claim (`request.auth.token.role`) | Capabilities                                                                                                                                                                                                           |
| --------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `student`                   | `student`                                         | Access published labs, launch isolated lab instances, submit flags, unlock progressive hints, manage own profile/bookmarks/tokens/sessions/export/self-delete. Zero access to other users' data or admin/staff routes. |
| `staff`                     | `instructor` or `admin`                           | All learner capabilities plus `/api/staff/*` (reviews, submissions, events) and `/api/admin/*` (learner roster, stats, invites, disable/re-enable, role updates, user deletion, metrics, health).                      |

### Custom Claim Enforcement & Anti-Escalation (`AUT-030`..`AUT-039`)

1. **Admin SDK Only:** Roles are changed ONLY via `PATCH /api/admin/users/:uid/role` or `npx tsx cli/role.ts <uid> <student|staff|instructor|admin>`, both of which call `syncUserRoleClaim(uid, claim)` and `revokeUserTokens(uid)` to force immediate claim propagation (`AUT-032`).
2. **Self-Role-Change & Self-Disable Blocked:** An instructor/admin CANNOT modify their own role (`400 self_role_change_forbidden`), disable themselves (`400 cannot_disable_self`), or delete themselves via admin endpoints (`400 self_delete_forbidden`).
3. **Zero Trust in Client Input (`AUT-037`..`AUT-039`):**
   - `firestore.rules` denies all direct client writes to `users` (blocking any client attempt to write `role`).
   - `PATCH /api/me` validates against a strict Zod whitelist (`UpdateProfile`) and preserves `existing.role`, ignoring/stripping any `role`, `disabled`, or `xp` field in request bodies.
   - `requireRole(...roles)` (`apps/portal/http.ts`) enforces server-side RBAC on every privileged route.

### Endpoint × Role Permission Matrix (`AUT-036`, `AUT-058`)

> In production `ADMIN_API=off`: every `/api/admin/*` and `/api/staff/*` route answers 404, whatever the role. Administration runs on the operator's machine; see [LOCAL-ADMIN-GUIDE](guides/LOCAL-ADMIN-GUIDE.md). The matrix describes `hosted` mode (development and tests).

| Endpoint                                                                                                                                                                                    | Anonymous | `student` | `staff`   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | --------- | --------- |
| `GET /healthz`, `GET /api/version`, `GET /api/auth/config`                                                                                                                                  | 200       | 200       | 200       |
| `GET /api/public/users/:handle`, `GET /api/public/certificates/:id`                                                                                                                         | 200 / 404 | 200 / 404 | 200 / 404 |
| `POST /api/login`, `POST /api/register`, `POST /api/auth/social`, `POST /api/auth/password-reset`                                                                                           | 200 / 4xx | 200 / 4xx | 200 / 4xx |
| `GET/PATCH/DELETE /api/me`, `POST /api/me/accept-rules`, `GET /api/me/export`                                                                                                               | **401**   | 200       | 200       |
| `GET/POST/DELETE /api/me/tokens*`, `GET/POST/DELETE /api/me/sessions*`, `GET /api/me/security`, `POST /api/logout-all`                                                                      | **401**   | 200 / 201 | 200 / 201 |
| `GET /api/home`, `GET /api/labs*`, `POST /api/labs/:id/*`, `GET /api/paths*`, `GET /api/leaderboard*`, `GET /api/bookmarks`                                                                 | **401**   | 200       | 200       |
| `GET /api/staff/reviews`, `GET /api/staff/submissions`, `GET /api/staff/events`                                                                                                             | **401**   | **403**   | 200       |
| `GET /api/admin/users`, `GET /api/admin/users/:uid`, `GET /api/admin/suspicious`, `GET /api/admin/stats`, `GET /api/admin/hints-history`, `GET /api/admin/health`, `GET /api/admin/metrics` | **401**   | **403**   | 200       |
| `GET/POST/DELETE /api/admin/invites*`                                                                                                                                                       | **401**   | **403**   | 200 / 201 |
| `POST /api/admin/users/:uid/disable`, `PATCH /api/admin/users/:uid/role`, `DELETE /api/admin/users/:uid`                                                                                    | **401**   | **403**   | 200       |

---

## 4. Invite & Account Lifecycle (`AUT-040`..`AUT-051`)

```mermaid
sequenceDiagram
  participant Staff
  participant PortalAPI
  participant Store as PortalStore / Firestore
  participant Learner

  Staff->>PortalAPI: POST /api/admin/invites (uid, name, role=student, ttlHours, singleUse)
  PortalAPI->>Store: Check active count <= 50, create invites/{code}
  PortalAPI-->>Staff: 201 { code, expiresAt }
  Staff-->>Learner: Share invite code / link
  Learner->>PortalAPI: POST /api/auth/social (idToken, code) or POST /api/login (code)
  PortalAPI->>Store: Verify !revoked & !expired; atomic claimInvite(sha256(code), identity)
  PortalAPI->>Store: putUser(role=student, invitedBy=staff.id) + linkIdentity + recordSession
  PortalAPI-->>Learner: 200 Set-Cookie: psess (HttpOnly, SameSite=Lax)
```

- **Per-Creator Active Invite Cap (`AUT-048`):** Maximum 50 active (non-revoked) invites per staff creator (`429 invite_limit`).
- **Default Role (`AUT-045`):** Invites default to `student` when `role` is omitted.
- **Provenance (`AUT-044`):** Created users record `invitedBy = invite.createdBy`.
- **Revocation & Resend (`AUT-046`, `AUT-047`):** `DELETE /api/admin/invites/:code` revokes immediately; `POST /api/admin/invites/:code/resend` refreshes TTL (+7 days) only for non-revoked invites.
- **Disable & Re-Enable (`AUT-049`, `AUT-050`):** Disabling sets `disabled: true`, immediately revokes ALL portal sessions and Firebase refresh tokens, and blocks both session cookies and Bearer API tokens with `403 account_disabled`. Re-enabling restores login capability while keeping all prior lab progress intact (previously revoked sessions remain invalid).
- **Rules Acceptance Tracking:** `POST /api/me/accept-rules` records `rulesAcceptedAt` (`TimestampMs`) and `rulesVersion` on the user record and appends a `rules_accepted` audit log entry.
- **Account Deletion (`AUT-051`):** `DELETE /api/me` (self-service) and `DELETE /api/admin/users/:uid` (staff) erase `users`, `progress`, `progress/*/notes`, `submissions`, `reviewQueue`, `events`, `identities`, `bookmarks`, `certificates`, `api_tokens`, and `sessions`, and revoke Firebase refresh tokens.
