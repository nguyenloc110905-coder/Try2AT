# Two Content-Lengths: which one counts?

## Root Cause & Classification

- **CWE:** CWE-444 (Inconsistent Interpretation of HTTP Requests)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The tiers pick different Content-Length values.

## Verification Walkthrough

1. Confirm `/admin` is blocked.
2. Send two lengths, the second being 0, with a request in the body.
3. Send a second request and read its response.

## Vulnerable Pattern

```ts
const length = headers.get('content-length'); // first here, last there
```

## Fixed Implementation

```ts
if (headers.getAll('content-length').length > 1) reject(400);
```

## Remediation Checklist

- Reject duplicate or conflicting length headers.
- Use HTTP/2 to the origin or one connection per request.
