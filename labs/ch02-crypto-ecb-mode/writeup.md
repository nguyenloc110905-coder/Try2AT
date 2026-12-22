# Why does everyone warn against ECB?

## Root Cause & Classification

- **CWE:** CWE-327 (Use of a Broken or Risky Cryptographic Algorithm)
- **OWASP Reference:** OWASP A04:2025 Cryptographic Failures

ECB blocks are independent and unauthenticated.

## Verification Walkthrough

1. Find the block boundaries.
2. Make an `admin`+padding block.
3. Splice it after an aligned head.

## Vulnerable Pattern

```ts
createCipheriv('aes-128-ecb', key, null);
```

## Fixed Implementation

```ts
createCipheriv('aes-256-gcm', key, randomNonce); // verify the tag
```

## Remediation Checklist

- Use authenticated encryption.
- Keep roles on the server.
