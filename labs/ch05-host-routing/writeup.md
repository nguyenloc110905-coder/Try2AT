# Check one name, follow another?

## Root Cause & Classification

- **CWE:** CWE-644 (Improper Neutralization of HTTP Headers)
- **OWASP Reference:** OWASP A05:2025 Injection

Two sources of truth for the destination.

## Verification Walkthrough

1. Read the Via header.
2. Use an absolute request target with a different Host.

## Vulnerable Pattern

```ts
check(url.host);
route(req.headers.host);
```

## Fixed Implementation

```ts
const target = url.host;
if (req.headers.host !== target) reject();
route(target);
```

## Remediation Checklist

- Reject mismatches between request line and Host.
- Keep internal services off the gateway.
