# Whose attempts is the server counting?

## Root Cause & Classification

- **CWE:** CWE-307 (Improper Restriction of Excessive Authentication Attempts)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

The throttle key comes from a header the caller controls.

## Verification Walkthrough

1. Trigger the lockout.
2. Vary `X-Forwarded-For` per attempt.
3. Iterate the PIN space.

## Vulnerable Pattern

```ts
const ip = req.headers['x-forwarded-for'] ?? req.socket.remoteAddress;
```

## Fixed Implementation

```ts
app.set('trust proxy', 1);
const key = accountId + '|' + req.ip;
```

## Remediation Checklist

- Trust only known proxy hops.
- Throttle per account as well as per address.
