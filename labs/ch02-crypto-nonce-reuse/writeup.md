# What breaks when a nonce is used twice?

## Root Cause & Classification

- **CWE:** CWE-323 (Reusing a Nonce in Encryption)
- **OWASP Reference:** OWASP A04:2025 Cryptographic Failures

Keystream reuse allows both decryption and forgery.

## Verification Walkthrough

1. Encrypt known text.
2. Derive the keystream.
3. Encrypt the forged pass yourself.

## Vulnerable Pattern

```ts
createCipheriv('aes-128-ctr', key, FIXED_IV);
```

## Fixed Implementation

```ts
createCipheriv('aes-256-gcm', key, randomBytes(12));
```

## Remediation Checklist

- Never reuse a nonce.
- Authenticate every token.
