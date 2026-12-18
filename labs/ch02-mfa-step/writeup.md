# Multi-Factor Authentication Step Bypass via Partial Session State

## Root Cause & Classification

- **CWE:** CWE-287 (Improper Authentication) / CWE-304 (Missing Critical Step in Authentication)
- **OWASP Reference:** OWASP Top 10 A07:2021 — Identification and Authentication Failures / OWASP API2:2023 — Broken Authentication

In VoltTech's two-step login flow, `POST /login` and `POST /api/login` verify the primary username and password, then immediately assign `s.actor = u.id` in the signed session alongside `s.mfaPending = 1` before redirecting to `/mfa-verify`. Meanwhile, the protected endpoint `GET /account/vault` uses only `ctx.needActor`, which checks whether `s.actor` is set without asserting `!s.mfaPending`. Treating a partially authenticated session as a full actor session lets any caller holding valid primary credentials skip the 6-digit email verification challenge completely.

## Verification Walkthrough

1. Sign in on VoltTech as `alice` / `alice123` (`POST /login` or `POST /api/login`), which sets a session with `actor` populated and `mfaPending: 1` while emailing a 6-digit code to the sandbox Webmail Client.
2. Without submitting the 6-digit code on `/mfa-verify`, navigate directly to `GET /account/vault` (or request it with `Accept: application/json`).
3. Confirm the server renders the Account Vault (`mfaCompleted: false`) and reveals your dynamic tenant flag.

## Vulnerable Pattern

```ts
router.post('/api/login', ctx.needTenant, (req, res) => {
  const u = repo.authenticateUser(username, password);
  if (!u) return res.status(401).json({ error: 'Invalid credentials' });

  issueMfaChallenge(labReq, u.id, u.username);
  // Populates full actor identity before MFA verification completes
  ctx.setSess(res, { ...s, actor: u.id, mfaPending: 1 });
  res.json({ id: u.id, mfaPending: true, next: `${ctx.basePath}/mfa-verify` });
});

router.get('/account/vault', ctx.needTenant, ctx.needActor, (req, res) => {
  // ctx.needActor checks s.actor only and ignores s.mfaPending
  return res.json({ account: actor.username, vaultStatus: 'opened' });
});
```

## Fixed Implementation

```ts
router.post('/api/login', ctx.needTenant, (req, res) => {
  const u = repo.authenticateUser(username, password);
  if (!u) return res.status(401).json({ error: 'Invalid credentials' });

  issueMfaChallenge(labReq, u.id, u.username);
  // Store only a scoped pre-auth pending reference; keep actor undefined until MFA passes
  ctx.setSess(res, { ...s, actor: undefined, pendingMfaActor: u.id, mfaIssuedAt: Date.now() });
  res.json({ mfaPending: true, next: `${ctx.basePath}/mfa-verify` });
});

const requireVerifiedActor = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) => {
  const { s } = req as LabReq;
  if (!s.actor || s.mfaPending) {
    return res
      .status(401)
      .json({ error: 'Complete two-step verification before accessing this resource.' });
  }
  return next();
};

router.get('/account/vault', ctx.needTenant, requireVerifiedActor, (req, res) => {
  return res.json({ account: actor.username, mfaCompleted: true });
});
```

## Remediation Checklist

- Never set the primary authenticated `actor` session claim prior to completing all required MFA factors; use a distinct short-lived `pendingMfaActor` claim usable solely on `/mfa-verify`.
- Enforce `!session.mfaPending` inside centralized authentication middleware (`needActor`) so every protected route is fail-closed by default.
- Rotate or regenerate the session identifier upon MFA completion to prevent session fixation across authentication stages.
- Add negative integration tests confirming every protected endpoint returns `401` or redirects to `/mfa-verify` while MFA remains pending.
