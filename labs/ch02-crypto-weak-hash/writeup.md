# Can a hash be read backwards?

## Root Cause & Classification

- **CWE:** CWE-916 (Password Hash With Insufficient Computational Effort)
- **OWASP Reference:** OWASP A04:2025 Cryptographic Failures

The hash can be reversed by enumeration.

## Verification Walkthrough

1. Read the export.
2. Enumerate the PIN range.
3. Sign in.

## Vulnerable Pattern

```ts
sha256(pin);
```

## Fixed Implementation

```ts
argon2id(password, { salt });
```

## Remediation Checklist

- Use a slow, salted password hash.
- Rate limit sign-in.
