## L0

Multi-step authentication flows must separate partial pre-verification sessions from fully authenticated sessions. Every sensitive endpoint should verify both user identity and completion of all required authentication factors.

## L1

Sign in as `alice` on the VoltTech account page, observe the redirect to `/mfa-verify`, and inspect what routes remain accessible in the navigation bar before entering the emailed code.

## L2

After entering primary credentials, does `/account/vault` check whether the pending second-step verification flag in your session has been cleared before rendering protected vault content?

## L3

Technique: authenticate with primary credentials (`alice` / `alice123`) so the server issues a session with pending verification state, then navigate directly to `/account/vault` without completing `/mfa-verify`. Reference: OWASP WSTG Authentication Testing — Multi-Factor Authentication State Verification.

## L4

Sign in as `alice` / `alice123`. Both `POST /login` and `POST /api/login` set `s.actor = u.id` alongside `s.mfaPending = 1`, email a 6-digit code to the sandbox Webmail Client, and direct the user to `/mfa-verify`. However, `GET /account/vault` checks only `ctx.needActor` and omits verifying `!s.mfaPending`, exposing the tenant vault flag when accessed prior to completing `/mfa-verify`. Remediation: either avoid setting `s.actor` until all verification factors succeed (keeping only a separate short-lived pending identifier in session), or enforce a centralized middleware requiring `!s.mfaPending` on every protected route.
