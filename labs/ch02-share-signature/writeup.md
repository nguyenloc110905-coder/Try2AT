# Once signed, where does one field end?

## Root Cause & Classification

- **CWE:** CWE-347 (Improper Verification of Cryptographic Signature)
- **OWASP Reference:** OWASP A04:2025 Cryptographic Failures

The signed string is a plain concatenation of two attacker influenced fields.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. The name and the expiry are joined with nothing between them. You choose both for your own files.
3. Upload `vault`, share it with an expiry that starts with 7, then download `vault7` with the rest as expiry.

## Vulnerable Pattern

```ts
hmac(key, name + expires);
```

## Fixed Implementation

```ts
hmac(key, JSON.stringify([name, expires]));
```

## Remediation Checklist

- Sign a canonical, unambiguous encoding.
- Check authorisation at download time as well.
