# Why can square brackets in a URL be dangerous?

## Root Cause & Classification

- **CWE:** CWE-943 (Improper Neutralization in Data Query Logic)
- **OWASP Reference:** OWASP A05:2025 Injection

Request structure decides query structure.

## Verification Walkthrough

1. Try `status[$ne]`.
2. Read the extra product.

## Vulnerable Pattern

```ts
db.products.find({ status: req.query.status });
```

## Fixed Implementation

```ts
db.products.find({ status: String(req.query.status) });
```

## Remediation Checklist

- Cast or validate types.
- Disable extended query parsing.
