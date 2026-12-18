# Client-Supplied Unit Price Manipulation in Express Checkout

## Root Cause & Classification

- **CWE:** CWE-602 (Client-Side Enforcement of Server-Side Security) / CWE-472 (External Control of Assumed-Immutable Web Parameter)
- **OWASP Reference:** OWASP Top 10 A04:2021 — Insecure Design / OWASP API6:2023 — Unrestricted Access to Sensitive Business Flows

MiniMart's Express Checkout page embeds the product unit price (`48000` cents, or $480.00) inside a client-submitted form parameter (`unitPrice`). On submission, `POST /express-checkout/confirm` looks up the product row to confirm it exists, but reads `req.body.unitPrice` to compute `total = qty * submittedPrice` instead of using the authoritative `prod.price` column from SQLite. Because `alice` has $25.00 (`2500` cents) in store credit, supplying a lower positive integer `unitPrice` passes both input validation and the wallet balance check.

## Verification Walkthrough

1. Sign in to MiniMart as `alice` / `alice123` ($25.00 balance) and open `/express-checkout`.
2. Attempt to purchase product `1` (Artisan Reserve Olive Oil Crate, $480.00) at the default `unitPrice: 48000` and observe the insufficient store credit error.
3. Replay `POST /express-checkout/confirm` with `{ "productId": 1, "qty": 1, "unitPrice": 100 }` ($1.00) and confirm the order succeeds, deducting $1.00 and returning your dynamic tenant flag.

## Vulnerable Pattern

```ts
router.post('/express-checkout/confirm', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const productId = Number(req.body?.productId);
  const qty = Number(req.body?.qty ?? 1);
  const prod = db
    .prepare('SELECT id, name, price FROM products WHERE tenant_id = ? AND id = ?')
    .get(s.tenant, productId) as { id: number; name: string; price: number } | undefined;

  if (!prod) return res.status(404).json({ error: 'Product not found.' });

  // Trusts client-supplied unitPrice instead of authoritative database price
  const submittedPrice = Number(req.body?.unitPrice ?? prod.price);
  if (!Number.isInteger(submittedPrice) || submittedPrice < 1) {
    return res.status(400).json({ error: 'Unit price must be positive.' });
  }
  const total = qty * submittedPrice;
  return finalizeExpressOrder(db, s, prod, qty, total);
});
```

## Fixed Implementation

```ts
router.post('/express-checkout/confirm', ctx.needTenant, ctx.needActor, (req, res) => {
  const { db, s } = req as LabReq;
  const productId = Number(req.body?.productId);
  const qty = Number(req.body?.qty ?? 1);
  if (
    !Number.isInteger(productId) ||
    productId <= 0 ||
    !Number.isInteger(qty) ||
    qty < 1 ||
    qty > 10
  ) {
    return res.status(400).json({ error: 'Invalid product or quantity.' });
  }

  const prod = db
    .prepare('SELECT id, name, price FROM products WHERE tenant_id = ? AND id = ?')
    .get(s.tenant, productId) as { id: number; name: string; price: number } | undefined;

  if (!prod || !Number.isInteger(prod.price) || prod.price < 1) {
    return res.status(404).json({ error: 'Product not found.' });
  }

  // Compute totals exclusively from server-side catalog pricing
  const total = qty * prod.price;
  return finalizeExpressOrder(db, s, prod, qty, total);
});
```

## Remediation Checklist

- Accept only immutable item identifiers (`productId`) and bounded quantities (`qty`) from clients; never accept prices, discounts, tax rates, or totals in request payloads.
- Recompute line-item subtotals and grand totals from authoritative catalog records inside the same database transaction that debits the user balance.
- Enforce strict integer bounds (`qty >= 1 && qty <= MAX_QTY`) and atomic conditional balance updates (`WHERE balance >= ?`) to prevent negative quantities or race conditions.
- Add automated tampering tests verifying that extra or altered `unitPrice` fields in checkout requests are ignored or rejected.
