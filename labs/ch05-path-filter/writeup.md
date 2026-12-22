# What is path traversal?

## Root Cause & Classification

- **CWE:** CWE-22 (Path Traversal)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

A blacklist replacement is not a path check.

## Verification Walkthrough

1. Open a manual.
2. See `../` disappear from the resolved path.
3. Nest the sequence.

## Vulnerable Pattern

```ts
const file = input.replace(/\.\.\//g, '');
```

## Fixed Implementation

```ts
const path = resolve(ROOT, input);
if (!path.startsWith(ROOT + sep)) reject();
```

## Remediation Checklist

- Canonicalise first, then check containment.
