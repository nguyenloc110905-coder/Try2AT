# Whose house does the reset link point to?

## Root Cause & Classification

- **CWE:** CWE-644 (Improper Neutralization of HTTP Headers)
- **OWASP Reference:** OWASP A05:2025 Injection

An attacker-controlled header decides where the secret link points.

## Verification Walkthrough

1. Read your own reset link.
2. Request one for admin with `Host: attacker.example`.
3. Use the captured token.

## Vulnerable Pattern

```ts
const link = 'https://' + req.headers.host + '/reset?token=' + token;
```

## Fixed Implementation

```ts
const link = config.publicUrl + '/reset?token=' + token;
```

## Remediation Checklist

- Use a configured base URL.
- Reject unknown Host values.
