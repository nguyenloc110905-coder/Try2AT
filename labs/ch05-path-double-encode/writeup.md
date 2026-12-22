# What slips through a second decode?

## Root Cause & Classification

- **CWE:** CWE-22 (Path Traversal)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Validation runs on a value that is transformed afterwards.

## Verification Walkthrough

1. Probe with plain and encoded traversal.
2. Double encode.

## Vulnerable Pattern

```ts
check(name);
open(decodeURIComponent(name));
```

## Fixed Implementation

```ts
const final = decodeURIComponent(name);
check(final);
open(final);
```

## Remediation Checklist

- Validate the exact value you use.
