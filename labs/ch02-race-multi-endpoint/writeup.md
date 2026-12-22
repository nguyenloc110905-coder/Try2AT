# Can you edit a cart while paying for it?

## Root Cause & Classification

- **CWE:** CWE-367 (TOCTOU Race Condition)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

Payment and fulfilment read the cart at different times.

## Verification Walkthrough

1. Buy a sticker and watch it settle.
2. Add the kit while it is processing.
3. Read the order after it ships.

## Vulnerable Pattern

```ts
order.items = cart; // at settlement
```

## Fixed Implementation

```ts
order.items = structuredClone(cart); // at payment, and freeze the cart
```

## Remediation Checklist

- Snapshot what was paid for.
- Lock the cart during settlement.
