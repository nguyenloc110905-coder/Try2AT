# How many guesses, one character at a time?

## Root Cause & Classification

- **CWE:** CWE-943 (Improper Neutralization in Data Query Logic)
- **OWASP Reference:** OWASP A05:2025 Injection

Operator injection turns a boolean endpoint into a read oracle.

## Verification Walkthrough

1. Confirm `$ne` returns true.
2. Extract digits with `^` patterns.
3. Redeem.

## Vulnerable Pattern

```ts
find({ owner, serial: req.body.serial });
```

## Fixed Implementation

```ts
if (typeof req.body.serial !== 'string') reject(); // plus rate limits
```

## Remediation Checklist

- Validate types.
- Limit attempts.
