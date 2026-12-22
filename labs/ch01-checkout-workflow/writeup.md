# What happens if you skip a checkout step?

## Root Cause & Classification

- **CWE:** CWE-841 (Improper Enforcement of Behavioral Workflow) / CWE-840 (Business Logic Errors)
- **OWASP Reference:** OWASP Top 10 A04:2021 — Insecure Design / OWASP WSTG Business Logic Testing

Linen & Loom implements a two-step checkout flow where `POST /checkout/pay` checks the buyer's store credit ($50.00 for `alice`) against the cart total ($420.00 for the Tailored Belgian Linen Coat), deducts the balance, and sets `checkoutStep: 2` in the session. However, `GET /checkout/confirm` trusts that the browser arrived via the normal form redirect and never asserts `session.checkoutStep === 2` or verifies a persisted paid order record. Direct navigation to the confirmation step completes order fulfillment without payment authorization.

## Verification Walkthrough

1. Sign in to Linen & Loom as `alice` / `alice123` ($50.00 store credit) and add the Tailored Belgian Linen Coat ($420.00) to your bag.
2. Observe on `/checkout` that submitting `POST /checkout/pay` fails with `Insufficient store credit for this order`.
3. Request `GET /checkout/confirm` directly while the coat remains in your bag and confirm the order is finalized without payment deduction, revealing your dynamic tenant flag.

## Vulnerable Pattern

```ts
router.get('/checkout/confirm', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const items = loadCartItems(db, s.actor!);

  // Trusts URL navigation order instead of verifying Step 1 payment authorization
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(s.actor);
  return res.renderOrderConfirmation(items);
});
```

## Fixed Implementation

```ts
router.post('/checkout/confirm', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const paymentAuthId = typeof req.body?.paymentAuthId === 'string' ? req.body.paymentAuthId : '';

  const confirmed = db.transaction(() => {
    const auth = db
      .prepare(
        `SELECT id, total FROM payment_authorizations
         WHERE tenant_id = ? AND user_id = ? AND id = ? AND status = 'authorized'`,
      )
      .get(s.tenant, s.actor, paymentAuthId) as { id: string; total: number } | undefined;

    if (!auth) return null;

    db.prepare(`UPDATE payment_authorizations SET status = 'consumed' WHERE id = ?`).run(auth.id);
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(s.actor);
    return auth;
  })();

  if (!confirmed) {
    return res.redirect(`${ctx.basePath}/checkout?err=Payment+authorization+required`);
  }
  return res.renderOrderConfirmation(confirmed);
});
```

## Remediation Checklist

- Model multi-step transactions as explicit server-side state machines where each step validates the persisted prior state (`status = 'authorized'`) before transitioning.
- Bind Step 2 confirmation to a single-use, server-generated payment authorization record and consume it atomically inside a database transaction.
- Perform state-changing order confirmations exclusively over `POST` (not idempotent `GET` navigation) with CSRF protection enabled.
- Write negative workflow tests attempting to invoke Step 2 and Step 3 endpoints out of sequence with insufficient funds or unverified state.
