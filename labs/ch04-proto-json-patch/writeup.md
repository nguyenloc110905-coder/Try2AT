# How far can a JSON Patch reach?

## Root Cause & Classification

- **CWE:** CWE-1321 (Prototype Pollution)
- **OWASP Reference:** OWASP A05:2025 Injection

Only one spelling of the prototype path is blocked.

## Verification Walkthrough

1. See `__proto__` rejected.
2. Use `constructor/prototype`.

## Vulnerable Pattern

```ts
if (path.includes('__proto__')) reject();
```

## Fixed Implementation

```ts
if (!ALLOWED_PATHS.has(op.path)) reject();
```

## Remediation Checklist

- Allowlist paths.
- Only follow own properties.
