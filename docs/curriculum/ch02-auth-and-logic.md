# Chapter 2 — Authentication, Sessions & Business-Logic Integrity

This study guide covers the defensive engineering patterns for authentication systems, multi-step verification state machines, federated OAuth 2.0 / OIDC login flows, token verification, and concurrency-safe commercial workflows. Every section focuses on durable server-side invariants and code-review practices rather than specific exercise paths.

---

## 1. Session Lifecycle & Token Hygiene

Authentication does not end when a password check succeeds. Secure applications manage the entire session lifecycle—issuance, rotation, expiration, revocation, and cryptographic integrity—strictly on the server.

### Core Lifecycle Invariants

- **Rotate Session Identifiers on Privilege Boundaries:** Always issue a fresh, cryptographically random session identifier whenever a caller transitions from anonymous to authenticated, completes multi-factor verification, or elevates privileges. Rotating on login prevents session fixation attacks.
- **Bind Sessions to Audience & Tenant:** Include explicit scope claims (`tenant`, `audience`, `purpose`) in signed session tokens and reject any token whose claims do not match the active service boundary.
- **Enforce Server-Side Expiration & Revocation:** Validate `iat` and `exp` claims on every request on the server. For logout, password changes, or security resets, invalidate the session record or increment a server-side session version counter so stolen cookies stop working immediately.
- **Strong Cryptographic Secrets & Constant-Time Verification:**
  - Never use hardcoded fallback keys, guessable secrets, or short symmetric HMAC secrets in production.
  - Validate signing algorithms against an explicit server-side allowlist (never trust the `alg` header in a client-supplied JWT to choose between asymmetric verification and `none` or HMAC).
  - Compare authentication tokens, reset codes, and MAC signatures using constant-time comparison (`crypto.timingSafeEqual`).
- **Rate-Limit Authentication & Recovery Endpoints:** Apply per-account and per-source throttling with progressive backoff on login, password reset, and OTP verification endpoints so credential stuffing and brute-force attempts cannot succeed silently.

---

## 2. Multi-Factor Authentication (MFA) State-Machine Enforcement

Two-step and multi-factor authentication flows introduce an intermediate **pre-authenticated** state between verifying the primary credential (password) and completing the second factor (TOTP, WebAuthn, or emailed one-time code). Many real-world MFA bypasses occur because the server confuses this intermediate state with a fully authenticated session.

### Designing an Unbypassable MFA State Machine

```text
[Anonymous]
   │  Primary credential verified
   ▼
[Pending MFA]  ──(only /mfa-verify & /logout allowed)──┐
   │  Second factor verified (constant-time, single-use) │
   ▼                                                     │
[Fully Authenticated] ◄──────────────────────────────────┘
```

1. **Separate Pre-Auth Identity from Full Session Identity:** Do **not** populate the primary authenticated user field (`session.actor` or `req.user`) until all required authentication factors have succeeded. Store only a short-lived, single-purpose pending reference (such as `pendingMfaUserId` and `pendingMfaExp`) in the pre-auth session.
2. **Centralize Full-Auth Middleware:** Enforce authentication and MFA completion in a single centralized middleware applied to every protected route (`requireFullyAuthenticated`). Individual route handlers should never have to remember to check `!session.mfaPending`.
3. **Bind OTP Codes to the Exact User & Challenge:** Store MFA challenges server-side tied to the specific `userId`, challenge nonce, short expiration window (typically 5 minutes), attempt counter, and single-use consumption flag. Reject replayed codes and lock or invalidate the challenge after a small number of failed attempts.
4. **Prevent Factor Downgrade & Cross-Account Substitution:** Never read the target username or `userId` from a client-supplied form field or cookie during the second-step verification request—derive the account exclusively from the server-verified pending MFA session.

---

## 3. Federated Login & OAuth 2.0 / OIDC State Verification

OAuth 2.0 and OpenID Connect delegate authentication to an identity provider (IdP), introducing redirect hops across browser tabs and third-party domains. Small validation omissions at callback boundaries lead directly to account takeover or cross-site login CSRF.

### Mandatory Callback & Redirect Controls

- **Cryptographically Bound `state` Parameter:** Generate a high-entropy random `state` nonce before redirecting to the IdP, store it in an `HttpOnly` cookie or server-side session bound to the initiating browser, and verify exact constant-time equality on callback before exchanging the authorization code.
- **PKCE (`S256`) for All Authorization Code Flows:** Generate a fresh `code_verifier` and send its SHA-256 `code_challenge` even for confidential server-side web applications to prevent authorization code interception and injection.
- **Exact Byte-for-Byte `redirect_uri` Allowlists:** Register exact callback URLs at the IdP and avoid wildcard subdomains, prefix matches, or loose regexes that can be bypassed with path traversal or open redirects.
- **Verify Identity Claims Before Linking Accounts:** Never automatically merge an OAuth login into an existing local account solely by matching an unverified email address. Require `email_verified === true` from a trusted issuer, verify `iss`, `aud`, `exp`, and `nonce` on ID tokens, and prompt for explicit re-authentication before linking a new external provider.

---

## 4. Atomic Checkout, Promotions & Concurrency-Safe Workflows

Commercial workflows—wallet transfers, coupon redemptions, gift-card applications, inventory reservation, and multi-step checkout approvals—are vulnerable to **TOCTOU (Time-of-Check to Time-of-Use)** race conditions when validation and state mutation execute as separate, non-atomic database operations.

### Eliminating Race Conditions & Logic Flaws

- **Enforce Guard Predicates Inside Atomic Mutations:** Replace read-then-write sequences (`SELECT balance` followed by `UPDATE balance`) with a single conditional update inside a database transaction:

```sql
UPDATE users
SET balance = balance - ?
WHERE tenant_id = ? AND id = ? AND balance >= ?;
```

Check `changes === 1` before fulfilling the order. If two concurrent requests arrive simultaneously, database row/write locking guarantees at most one succeeds when funds only cover a single purchase.

- **Single-Use Coupon & Redemption Constraints:** Back one-time coupons, referral credits, and idempotent order confirmations with database `UNIQUE` constraints (for example, `UNIQUE(tenant_id, user_id, coupon_code)`) rather than application-level `SELECT COUNT(*)` checks.
- **Idempotency Keys for State-Changing Operations:** Require client-generated idempotency keys on payment confirmations and payout requests, storing the outcome transactionally so retried or parallel requests return the original result without duplicating side effects.
- **Server-Authoritative Totals & Bounds:** Compute subtotals, discounts, tax, and final totals exclusively from server-side catalog records in integer minor units. Reject negative quantities, zero/negative unit prices, and stacked discounts that violate explicit policy ceilings.

---

## 5. Defensive Code-Review Checklist

Use this checklist when auditing authentication handlers, federated login callbacks, and commercial workflows:

### Sessions & Credentials

- [ ] Does login rotate the session token and invalidate any prior session state?
- [ ] Are token signatures, reset codes, and OTP values compared with constant-time equality?
- [ ] Are signing keys loaded exclusively from environment secrets with explicit algorithm allowlists?
- [ ] Are login, OTP verification, and password-reset routes protected by rate limiting and attempt caps?

### Multi-Step & MFA State Machines

- [ ] Does the pre-MFA state avoid populating the fully authenticated actor identity?
- [ ] Does a single centralized auth middleware verify full MFA completion on every protected HTML and JSON route?
- [ ] Are MFA codes bound to the server-side pending user ID, short-lived, and invalidated immediately upon use?

### OAuth 2.0 / OIDC Integration

- [ ] Is a random, session-bound `state` nonce generated and verified in constant time on every callback?
- [ ] Are `redirect_uri` values validated by exact allowlist matching rather than prefix or regex checks?
- [ ] Are ID token `iss`, `aud`, `exp`, `nonce`, and `email_verified` claims verified before authenticating or linking accounts?

### Atomic Business Logic & Concurrency

- [ ] Are balance deductions, coupon redemptions, and inventory reservations performed inside atomic transactions with conditional `WHERE` guards or `UNIQUE` constraints?
- [ ] Does every checkout endpoint recompute prices and discount ceilings strictly from server-side tables?
- [ ] Are multi-step approval or fulfillment transitions verified against persisted server state on every transition?
