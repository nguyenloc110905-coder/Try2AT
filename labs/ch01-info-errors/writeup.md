# Production Diagnostics & Header Information Disclosure

## Root Cause & Classification

- **CWE:** CWE-200 (Exposure of Sensitive Information to an Unauthorized Actor) / CWE-489 (Active Debug Code)
- **OWASP Reference:** OWASP Top 10 A05:2021 — Security Misconfiguration / OWASP API8:2023 — Security Misconfiguration

PageTurn Books shipped global Express middleware that appends `X-Diagnostics-Path: /diagnostics` to every HTTP response and left `/diagnostics` and `/api/diagnostics` mounted in the public router. Although both routes check for a tenant session (`ctx.needTenant`), they enforce neither an internal network boundary nor an operator role. As a result, any visitor or standard storefront user can discover the diagnostic route from response headers and read internal runtime metadata and release tokens.

## Verification Walkthrough

1. Load the PageTurn Books storefront homepage (`/`) and inspect the HTTP response headers in DevTools or an HTTP client to observe `X-Diagnostics-Path: /diagnostics`.
2. Navigate to `/diagnostics` or send `GET /api/diagnostics` within the active tenant session.
3. Confirm the server returns `HTTP 200` with the JSON diagnostics snapshot (`service`, `environment: "production-debug"`, and `releaseToken`) holding your dynamic tenant flag.

## Vulnerable Pattern

```ts
export default function registerRoutes(router: Router, ctx: LabContext) {
  // Emits internal route hints on every public HTTP response
  router.use((_req, res, next) => {
    res.setHeader('X-Diagnostics-Path', '/diagnostics');
    next();
  });

  // Exposes runtime secrets to any tenant session without operator authorization
  router.get('/api/diagnostics', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    res.json({
      service: 'pageturn-storefront',
      environment: 'production-debug',
      releaseToken: getRuntimeReleaseToken(s.tenant),
    });
  });
}
```

## Fixed Implementation

```ts
export default function registerRoutes(router: Router, ctx: LabContext) {
  // Only expose minimal readiness probes without advertising debug paths or secrets
  router.get('/healthz', (_req, res) => {
    res.json({ ok: true });
  });

  // Gate operational telemetry behind explicit admin authentication and internal origin checks
  router.get('/api/internal/diagnostics', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    if (actor?.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator privileges required' });
    }
    return res.json({
      service: 'pageturn-storefront',
      environment: process.env.NODE_ENV ?? 'production',
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });
}
```

## Remediation Checklist

- Remove `X-Diagnostics-Path`, `X-Powered-By`, and other custom framework or internal routing headers from production HTTP responses.
- Strip debug routes and verbose runtime dumps behind environment-gated build flags so they are never mounted on public customer listeners.
- Keep health checks (`/healthz`) strictly limited to boolean readiness status, omitting environment names, build metadata, tokens, and stack traces.
- Route genuine operational telemetry over a dedicated internal management interface protected by mutual authentication and role-based access control.
