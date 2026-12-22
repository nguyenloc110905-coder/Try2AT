# Buy minus one item: who pays whom?

## Root Cause & Classification

- **CWE:** CWE-1284 (Improper Validation of Specified Quantity in Input)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

Quantities are only checked for being integers.

## Verification Walkthrough

1. Order one console and see the refusal.
2. Add a hoodie line with quantity -9.
3. Read the activation key.

## Vulnerable Pattern

```ts
if (!Number.isInteger(quantity)) reject();
```

## Fixed Implementation

```ts
if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) reject();
```

## Remediation Checklist

- Enforce positive bounds on every line.
- Recheck totals and stock in the same transaction.
