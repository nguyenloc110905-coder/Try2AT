# Is a JSON-only API safe from CSRF?

## Root Cause & Classification

- **CWE:** CWE-352 (Cross-Site Request Forgery)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The API assumes only preflighted requests can reach it, yet accepts a JSON body labelled text/plain, which needs no preflight.

## Verification Walkthrough

1. Add a payout to your own account.
2. Host a page that posts JSON as text/plain with credentials.
3. Deliver it and check the objective.

## Vulnerable Pattern

```ts
const data = JSON.parse(rawBody);
```

## Fixed Implementation

```ts
if (req.headers['content-type'] !== 'application/json' || !verifyCsrf(req))
  return res.sendStatus(415);
```

## Remediation Checklist

- Reject unexpected content types.
- Require a CSRF token or a custom header.
- Use SameSite cookies.
