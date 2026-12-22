# When does zero equal a password?

## Root Cause & Classification

- **CWE:** CWE-502 (Deserialization of Untrusted Data)
- **OWASP Reference:** OWASP A08:2025 Software or Data Integrity Failures

The attacker controls the operand type of a loose comparison.

## Verification Walkthrough

1. Decode your object.
2. Send `token: true` for admin.

## Vulnerable Pattern

```ts
if (data.token == storedToken) signIn();
```

## Fixed Implementation

```ts
if (typeof data.token === 'string' && timingSafeEqual(...)) signIn();
```

## Remediation Checklist

- Check types first.
- Use strict, constant-time comparison.
