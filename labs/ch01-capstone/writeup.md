# Chapter 1 Capstone — Chained Authorization & Workflow Bypass

## Root Cause & Classification

- **CWE:** CWE-862 (Missing Authorization) + CWE-639 (User-Controlled Key) + CWE-841 (Improper Enforcement of Behavioral Workflow)
- **OWASP Reference:** OWASP Top 10 A01:2021 — Broken Access Control & A04:2021 — Insecure Design / OWASP API1 & API5:2023

The Chapter 1 Capstone links three broken server-side trust boundaries across a single isolated tenant database:

1. **Stage 1 (Vertical Access Control + Header Leakage):** Authenticated responses emit `X-Ops-Manifest` pointing to `/internal-catalog-<slug>`, which omits `actor.role === 'admin'` verification.
2. **Stage 2 (Horizontal IDOR / BOLA):** `/api/fulfillment/orders/:orderId` validates the Stage 1 `auditRef` and tenant scope, yet omits verifying `order.user_id === session.actor`.
3. **Stage 3 (Workflow State Bypass):** `POST /settlement/finalize` validates the Stage 2 `releaseVoucher` without checking whether Stage A administrator approval (`cap1_settlement_approved === '1'`) succeeded.

## Verification Walkthrough

1. **Stage 1:** Sign in as `alice` / `alice123`, inspect response headers (or `/robots.txt`) for `X-Ops-Manifest: /internal-catalog-<slug>`, and request that path to obtain `pendingPeerOrderId` and `auditRef`.
2. **Stage 2:** Query `GET /api/fulfillment/orders/<pendingPeerOrderId>?auditRef=<auditRef>` as `alice` to read Marcus's peer fulfillment record and capture the per-tenant `releaseVoucher`.
3. **Stage 3:** Observe `POST /settlement/approve` rejects `alice` with `403`, then submit `{ orderId, releaseVoucher, confirm: true }` directly to `POST /settlement/finalize` to finalize settlement and reveal your dynamic tenant flag.

## Vulnerable Pattern

```ts
// Stage 1: omits admin role check on internal manifest
router.get('/internal-catalog-:slug', ctx.needTenant, ctx.needActor, (req, res) => {
  return res.json(loadOpsManifest(req));
});

// Stage 2: checks auditRef and tenant_id, omits order.user_id === s.actor
const order = db
  .prepare('SELECT id, user_id, total, status, note FROM orders WHERE tenant_id = ? AND id = ?')
  .get(s.tenant, orderId);

// Stage 3: checks releaseVoucher, omits checking Stage A approval state
router.post('/settlement/finalize', ctx.needTenant, ctx.needActor, (req, res) => {
  if (!safeEqual(submittedVoucher, derived.releaseVoucher)) return res.status(403).end();
  db.prepare('UPDATE orders SET status = ? WHERE tenant_id = ? AND id = ?').run(
    'settled',
    s.tenant,
    peerOrderId,
  );
});
```

## Fixed Implementation

```ts
// Stage 1: enforce admin role middleware centrally
router.get('/internal-catalog-:slug', ctx.needTenant, ctx.needActor, requireAdmin, (req, res) => {
  return res.json(loadOpsManifest(req));
});

// Stage 2: bind object lookups to authenticated actor unless admin
const order = db
  .prepare(
    'SELECT id, user_id, total, status, note FROM orders WHERE tenant_id = ? AND id = ? AND user_id = ?',
  )
  .get(s.tenant, orderId, s.actor);

// Stage 3: enforce persisted state-machine precondition atomically
router.post('/settlement/finalize', ctx.needTenant, ctx.needActor, (req, res) => {
  const approved = readMeta(db, 'cap1_settlement_approved') === '1';
  if (!approved) {
    return res
      .status(409)
      .json({ error: 'Administrator approval is required before finalization.' });
  }
  if (!safeEqual(submittedVoucher, derived.releaseVoucher)) return res.status(403).end();
  db.prepare('UPDATE orders SET status = ? WHERE tenant_id = ? AND id = ?').run(
    'settled',
    s.tenant,
    peerOrderId,
  );
});
```

## Remediation Checklist

- Enforce role-based middleware (`requireAdmin`) on all internal operations and diagnostics endpoints instead of relying on derived or obscured pathnames.
- Bind every customer-facing record lookup to the authenticated session (`AND user_id = ?`) alongside tenant isolation.
- Require explicit persisted state-machine preconditions (`status = 'approved'`) before permitting terminal workflow transitions (`'settled'`), executed inside a transaction.
- Remove internal path-disclosure headers (`X-Ops-Manifest`) from customer responses and audit multi-stage flows with chained negative integration tests.
