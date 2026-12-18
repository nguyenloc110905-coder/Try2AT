# GraphQL Introspection Disclosure and Unauthenticated-Role Resolver

## Root Cause & Classification

- **CWE:** CWE-862 (Missing Authorization) / CWE-200 (Exposure of Sensitive Information)
- **OWASP Reference:** OWASP API Security Top 10 — API5:2023 Broken Function Level Authorization & API9:2023 Improper Inventory Management

TradeHub's `POST /api/graphql` endpoint leaves full `__schema` and `__type` introspection enabled in production and exposes an internal query field (`internalAuditRecord`) alongside public catalog queries (`catalogProducts`). While the `internalAuditRecord` resolver checks `ctx.loadActor(db, s.actor)` to confirm the caller is signed in, it omits checking whether `actor.role` belongs to `partner_ops` or `admin`. Standard buyers can enumerate the schema via introspection and immediately execute the internal audit resolver.

## Verification Walkthrough

1. Sign in to TradeHub as `alice` / `alice123` and open `/graphql-explorer` or target `POST /api/graphql`.
2. Execute a GraphQL introspection query `{ __schema { types { name fields { name } } } }` and identify the `internalAuditRecord` field on `Query` (`InternalAuditRecord` type).
3. Query `{ internalAuditRecord { service status verificationToken } }` using Alice's buyer session and confirm the JSON response returns your dynamic tenant flag in `data.internalAuditRecord.verificationToken`.

## Vulnerable Pattern

```ts
if (field.name === 'internalAuditRecord') {
  const actor = ctx.loadActor(db, s.actor);
  if (!actor) {
    return res.status(401).json({ errors: [{ message: 'Authentication required.' }] });
  }
  // Missing role check: any authenticated buyer can invoke internalAuditRecord
  return res.json({
    data: {
      internalAuditRecord: {
        service: 'tradehub-partner-audit',
        status: 'verified',
        verificationToken: getVerificationToken(s.tenant),
      },
    },
  });
}
```

## Fixed Implementation

```ts
// Reject introspection queries in production unless staff-authenticated
if (
  (field.name === '__schema' || field.name === '__type') &&
  process.env.NODE_ENV === 'production'
) {
  return res.status(403).json({ errors: [{ message: 'GraphQL introspection is disabled.' }] });
}

if (field.name === 'internalAuditRecord') {
  const actor = ctx.loadActor(db, s.actor);
  if (!actor) {
    return res.status(401).json({ errors: [{ message: 'Authentication required.' }] });
  }
  if (actor.role !== 'partner_ops' && actor.role !== 'admin') {
    return res.status(403).json({ errors: [{ message: 'Forbidden: partner_ops role required.' }] });
  }
  return res.json({
    data: { internalAuditRecord: loadAuthorizedAuditSummary(s.tenant) },
  });
}
```

## Remediation Checklist

- Enforce granular field- and resolver-level RBAC checks inside every GraphQL resolver or directive rather than relying on authentication alone.
- Disable `__schema` and `__type` introspection on customer-facing production GraphQL endpoints, serving schemas only to authorized internal tooling.
- Split public buyer schemas from internal operations schemas so privileged fields are never registered on public GraphQL gateways.
- Add authorization matrix tests covering every root `Query` and `Mutation` field under unauthenticated, standard customer, and privileged roles.
