# Buy a bundle, return the parts: how much comes back?

## Root Cause & Classification

- **CWE:** CWE-840 (Business Logic Errors)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

Purchases use the bundle price while refunds use catalogue prices.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. Compare the refund per item with the price actually paid.
3. Buy the bundle, return both items, repeat until you hold 150, then buy the ticket.

## Vulnerable Pattern

```ts
wallet += catalogue[item].price;
```

## Fixed Implementation

```ts
wallet += order.paidShare[item]; // allocated at purchase, sums to the price paid
```

## Remediation Checklist

- Record what was paid per line.
- Assert that refunds never exceed the order total.
