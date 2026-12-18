# Horizontal Access Control: Order Receipt IDOR

## Root Cause & Classification

- **CWE:** CWE-639 (Authorization Bypass Through User-Controlled Key)
- **OWASP Reference:** OWASP Top 10 A01:2021 — Broken Access Control / OWASP API1:2023 — Broken Object Level Authorization (BOLA)

The MiniMart order receipt handler trusts a client-supplied numeric route parameter (`:id`) and verifies only that the caller is authenticated within the active tenant. It omits object-level ownership enforcement (`order.user_id === session.actor`) and skips checking whether the caller holds an administrative role before reading the database row. Because authentication confirms _who_ is making the request rather than _what records_ they may access, any signed-in customer can supply an adjacent order identifier and retrieve another customer's receipt.

## Verification Walkthrough

1. Sign in to MiniMart as `alice` / `alice123` and request `GET /api/orders` (or open the order history page) to observe the numeric IDs assigned to your own orders and spot gaps in the sequence.
2. Request `GET /api/orders/:id` (or `/orders/:id`) with an adjacent numeric order ID belonging to another customer (`bob`) inside the same tenant.
3. Confirm the server returns `HTTP 200` with another customer's order items and delivery `note` containing your dynamic tenant flag (`FLAG{...}` placeholder).

## Vulnerable Pattern

```ts
router.get('/api/orders/:id', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const orderId = Number(req.params.id);

  // Missing ownership predicate: fetches any order inside the tenant by ID alone
  const order = db
    .prepare('SELECT id, user_id, total, status, note FROM orders WHERE tenant_id = ? AND id = ?')
    .get(s.tenant, orderId) as OrderRow | undefined;

  if (!order) return res.status(404).json({ error: 'Order not found' });
  return res.json({ id: order.id, total: order.total, status: order.status, note: order.note });
});
```

## Fixed Implementation

```ts
router.get('/api/orders/:id', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order identifier' });
  }

  const actor = ctx.loadActor(db, s.actor);
  const isAdmin = actor?.role === 'admin';
  const order = isAdmin
    ? db
        .prepare(
          'SELECT id, user_id, total, status, note FROM orders WHERE tenant_id = ? AND id = ?',
        )
        .get(s.tenant, orderId)
    : db
        .prepare(
          'SELECT id, user_id, total, status, note FROM orders WHERE tenant_id = ? AND id = ? AND user_id = ?',
        )
        .get(s.tenant, orderId, s.actor);

  if (!order) return res.status(404).json({ error: 'Order not found' });
  return res.json({ id: order.id, total: order.total, status: order.status, note: order.note });
});
```

## Remediation Checklist

- Scope every single-record database query by both tenant identifier and authenticated owner (`WHERE tenant_id = ? AND id = ? AND user_id = ?`) unless an explicit admin permission check succeeds.
- Centralize object authorization in a shared repository helper (`getOrderDetail(id, actorId, { isAdmin })`) rather than repeating checks in individual Express route handlers.
- Return a uniform `404 Not Found` (or `403 Forbidden`) response for unauthorized or nonexistent IDs so callers cannot probe whether peer record identifiers exist.
- Add automated negative integration tests verifying that a standard customer receives `403` or `404` when requesting a peer user's order ID.
