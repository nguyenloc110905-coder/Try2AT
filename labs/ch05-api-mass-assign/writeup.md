# What do you get by sending one extra field?

## Root Cause & Classification

- **CWE:** CWE-915 (Mass Assignment)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The handler copies a protected nested property from the request.

## Verification Walkthrough

1. Read the profile.
2. Patch the nested limit.
3. Export.

## Vulnerable Pattern

```ts
Object.assign(user, req.body);
```

## Fixed Implementation

```ts
user.displayName = schema.parse(req.body).displayName;
```

## Remediation Checklist

- Allowlist writable fields.
