# What is prototype pollution?

## Root Cause & Classification

- **CWE:** CWE-1321 (Prototype Pollution)
- **OWASP Reference:** OWASP A08:2025 Software or Data Integrity Failures

The merge helper walks into `__proto__`, so inherited properties can be planted.

## Verification Walkthrough

1. `PATCH` `{"__proto__":{"isAdmin":true}}`.
2. `GET /api/backoffice`.

## Vulnerable Pattern

```ts
for (const k in source) merge(target[k], source[k]);
```

## Fixed Implementation

```ts
for (const k of Object.keys(source)) {
  if (['__proto__', 'constructor', 'prototype'].includes(k)) continue;
}
if (Object.hasOwn(session, 'isAdmin') && session.isAdmin === true) allow();
```

## Remediation Checklist

- Reject prototype keys.
- Check own properties for authorization decisions.
