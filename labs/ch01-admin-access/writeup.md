# Missing Function-Level Access Control on Admin Console

## Root Cause & Classification

- **CWE:** CWE-862 (Missing Authorization) / CWE-306 (Missing Authentication for Critical Function)
- **OWASP Reference:** OWASP Top 10 A01:2021 — Broken Access Control / OWASP API5:2023 — Broken Function Level Authorization (BFLA)

VoltTech Electronics hides the `/admin-console` link from the storefront navigation bar and lists `Disallow: /admin-console` in `/robots.txt`, treating UI obscurity as a security control. On the server, both `GET /admin-console` and `GET /api/admin-console` apply `ctx.needTenant` and `ctx.needActor`, which verify only that the caller has signed in. Because neither handler checks `actor.role === 'admin'`, any authenticated customer account can invoke administrative routes directly and read internal user directories and audit tokens.

## Verification Walkthrough

1. Sign in to VoltTech as customer `alice` / `alice123`.
2. Request `GET /robots.txt` to discover the disallowed administrative route `Disallow: /admin-console`.
3. Navigate to `/admin-console` or request `GET /api/admin-console` using Alice's session and confirm `HTTP 200` is returned with the internal user table and `auditToken` containing your dynamic tenant flag.

## Vulnerable Pattern

```ts
router.get('/api/admin-console', ctx.needTenant, ctx.needActor, (req, res) => {
  const { s } = req as LabReq;
  // Verifies authentication (needActor) but omits checking actor.role === 'admin'
  return res.json({
    panel: 'volttech-admin',
    auditToken: getAdminAuditToken(s.tenant),
  });
});
```

## Fixed Implementation

```ts
function requireRole(ctx: LabContext, allowedRoles: readonly string[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    if (!actor || !allowedRoles.includes(actor.role)) {
      return res.status(403).json({ error: 'Administrator role required' });
    }
    return next();
  };
}

router.get(
  '/api/admin-console',
  ctx.needTenant,
  ctx.needActor,
  requireRole(ctx, ['admin']),
  (req, res) => {
    const { s } = req as LabReq;
    return res.json({
      panel: 'volttech-admin',
      status: 'authorized',
      tenant: s.tenant,
    });
  },
);
```

## Remediation Checklist

- Enforce a reusable `requireRole('admin')` middleware on every administrative HTML view and JSON API route, never relying on hidden links or `robots.txt` entries.
- Apply deny-by-default authorization policies on `/admin*` and `/api/admin*` router mounts so newly added endpoints inherit privilege checks automatically.
- Avoid listing sensitive administrative or internal pathnames in public `/robots.txt` files; use `X-Robots-Tag: noindex` headers on authenticated responses if indexing control is needed.
- Include negative role-matrix tests in CI confirming standard customer accounts receive `403 Forbidden` on every admin endpoint.
