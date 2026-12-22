# What kind of signature is "none"?

## Root Cause & Classification

- **CWE:** CWE-347 (Improper Verification of Cryptographic Signature)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

The verification code takes the algorithm from the token and accepts `none`.

## Verification Walkthrough

1. Request a token.
2. Forge an administrator token.
3. Call `/api/admin/report` with it.

## Vulnerable Pattern

```ts
if (header.alg !== 'none') checkSignature(token);
```

## Fixed Implementation

```ts
jwtVerify(token, key, { algorithms: ['HS256'] });
```

## Remediation Checklist

- Allow only the algorithms you issue.
- Check expiry, issuer and audience.
