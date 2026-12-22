# A GET with a body: what does the cache see?

## Root Cause & Classification

- **CWE:** CWE-349 (Acceptance of Extraneous Untrusted Data With Trusted Data)
- **OWASP Reference:** OWASP A06:2025 Insecure Design

An unkeyed request body changes a cached response.

## Verification Walkthrough

1. Observe caching headers.
2. Wait for expiry.
3. Poison with a GET body and let the member load the page.

## Vulnerable Pattern

```ts
const api = req.body.api ?? req.query.api; // cache key: path + query
```

## Fixed Implementation

```ts
if (req.method === 'GET') req.body = {}; // or include the body in the key
```

## Remediation Checklist

- Reject GET bodies at the edge.
- Never let request input choose API endpoints.
