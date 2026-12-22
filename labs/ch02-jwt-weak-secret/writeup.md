# How long does a short signing key last?

## Root Cause & Classification

- **CWE:** CWE-347 (Improper Verification of Cryptographic Signature)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

The signing key is a dictionary word, so it can be recovered offline from any token.

## Verification Walkthrough

1. Request a token.
2. Forge an administrator token.
3. Call `/api/admin/report` with it.

## Vulnerable Pattern

```ts
const key = 'sunshine';
```

## Fixed Implementation

```ts
const key = crypto.randomBytes(32); // load from a secret manager
```

## Remediation Checklist

- Use at least 256 random bits and rotate keys.
- Check expiry, issuer and audience.
