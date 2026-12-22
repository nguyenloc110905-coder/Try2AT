# Is decoding a JWT the same as verifying it?

## Root Cause & Classification

- **CWE:** CWE-347 (Improper Verification of Cryptographic Signature)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

The server decodes the claims and never checks the signature.

## Verification Walkthrough

1. Request a token.
2. Forge an administrator token.
3. Call `/api/admin/report` with it.

## Vulnerable Pattern

```ts
const claims = decode(token.split('.')[1]);
```

## Fixed Implementation

```ts
const claims = jwtVerify(token, key, { algorithms: ['HS256'] });
```

## Remediation Checklist

- Always verify the signature before trusting a claim.
- Check expiry, issuer and audience.
