# What is NoSQL injection?

## Root Cause & Classification

- **CWE:** CWE-943 (Improper Neutralization in Data Query Logic)
- **OWASP Reference:** OWASP A05:2025 Injection

Request values are used as query filters without type checks.

## Verification Walkthrough

1. Sign in as `alice`.
2. Replace both values with operator objects.
3. Read `adminSeal`.

## Vulnerable Pattern

```ts
users.findOne({ username: req.body.username, password: req.body.password });
```

## Fixed Implementation

```ts
const { username, password } = LoginSchema.parse(req.body); // both z.string()
```

## Remediation Checklist

- Validate types with a schema.
- Compare password hashes outside the query.
