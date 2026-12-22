# Host is checked strictly: what else is read?

## Root Cause & Classification

- **CWE:** CWE-644 (Improper Neutralization of HTTP Headers)
- **OWASP Reference:** OWASP A05:2025 Injection

A client-supplied forwarding header is trusted.

## Verification Walkthrough

1. Confirm Host is checked.
2. Add X-Forwarded-Host.
3. Use the captured token.

## Vulnerable Pattern

```ts
const host = req.headers['x-forwarded-host'] ?? req.headers.host;
```

## Fixed Implementation

```ts
const host = config.publicHost;
```

## Remediation Checklist

- Strip forwarding headers at the edge.
