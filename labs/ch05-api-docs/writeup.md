# Exposed Internal Endpoint in Public OpenAPI Specification

## Root Cause & Classification

- **CWE:** CWE-862 (Missing Authorization) / CWE-200 (Exposure of Sensitive Information)
- **OWASP Reference:** OWASP API Security Top 10 — API9:2023 Improper Inventory Management & API5:2023 Broken Function Level Authorization

TradeHub B2B publishes its full OpenAPI 3.1 document at `GET /api/openapi.json` to power the interactive `/api-explorer` portal. That public schema documents an internal operations route—`GET /api/v2/internal/settlement-key`, annotated as intended for `partner_ops` only—yet the Express route handler applies only `ctx.needTenant` and `ctx.needActor`. Any standard buyer account can discover the internal path from the API inventory and invoke it without role authorization.

## Verification Walkthrough

1. Sign in to TradeHub B2B as buyer `alice` / `alice123` and open `/api-explorer` or fetch `GET /api/openapi.json`.
2. Inspect the `paths` map in the OpenAPI document to locate `/api/v2/internal/settlement-key` under the `Internal Partner Ops` tag.
3. Send `GET /api/v2/internal/settlement-key` using Alice's buyer session and confirm `HTTP 200` returns `exportToken` containing your dynamic tenant flag.

## Vulnerable Pattern

```ts
// Publicly serves internal partner_ops operations inside the customer OpenAPI schema
router.get('/api/openapi.json', ctx.needTenant, (_req, res) => {
  res.json(buildOpenApiDocument(ctx.basePath));
});

// Missing role enforcement on internal settlement endpoint
router.get('/api/v2/internal/settlement-key', ctx.needTenant, ctx.needActor, (req, res) => {
  const { s } = req as LabReq;
  res.json({
    service: 'tradehub-settlement',
    exportToken: getSettlementExportToken(s.tenant),
  });
});
```

## Fixed Implementation

```ts
router.get('/api/openapi.json', ctx.needTenant, (_req, res) => {
  // Publish only customer-facing operations in the public OpenAPI document
  res.json(buildPublicOpenApiDocument(ctx.basePath));
});

router.get('/api/v2/internal/settlement-key', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const actor = ctx.loadActor(db, s.actor);
  if (actor?.role !== 'partner_ops' && actor?.role !== 'admin') {
    return res.status(403).json({ error: 'Partner operations role required.' });
  }
  return res.json({
    service: 'tradehub-settlement',
    status: 'authorized',
  });
});
```

## Remediation Checklist

- Separate internal administrative or partner-ops OpenAPI specifications from public developer portals and gate internal docs behind staff authentication.
- Enforce explicit server-side role authorization (`partner_ops` / `admin`) on every `/api/v2/internal/*` route via shared router middleware.
- Automate OpenAPI-to-router inventory audits in CI to verify every documented internal operation declares and enforces a non-customer authorization guard.
- Retire or restrict legacy and v2 internal endpoints behind private service meshes or mTLS gateways rather than exposing them on the public buyer listener.
