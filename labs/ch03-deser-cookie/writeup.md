# Can you trust an object stored in a cookie?

## Root Cause & Classification

- **CWE:** CWE-502 (Deserialization of Untrusted Data)
- **OWASP Reference:** OWASP A08:2025 Software or Data Integrity Failures

Authorisation data travels through the client unprotected.

## Verification Walkthrough

1. Decode the session.
2. Change the role.
3. Request the ledger.

## Vulnerable Pattern

```ts
const session = JSON.parse(base64(cookie));
```

## Fixed Implementation

```ts
const session = await store.get(randomSessionId);
```

## Remediation Checklist

- Server-side sessions or authenticated encryption.
