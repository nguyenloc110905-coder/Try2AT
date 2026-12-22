# Can a query string touch a prototype?

## Root Cause & Classification

- **CWE:** CWE-1321 (Prototype Pollution)
- **OWASP Reference:** OWASP A05:2025 Injection

A path-based setter writes into the prototype.

## Verification Walkthrough

1. See how dotted keys nest.
2. Use `__proto__.debug`.

## Vulnerable Pattern

```ts
for (const p of path) node = node[p] ??= {};
```

## Fixed Implementation

```ts
if (['__proto__', 'constructor', 'prototype'].includes(p)) reject();
```

## Remediation Checklist

- Block dangerous keys.
- Use Map or null-prototype objects.
