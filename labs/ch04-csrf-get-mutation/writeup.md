# Can a single link change your account?

## Root Cause & Classification

- **CWE:** CWE-352 (Cross-Site Request Forgery)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The address is changed by a GET request, and Lax cookies are sent with cross-site top-level navigations.

## Verification Walkthrough

1. Change your own address and note it is a GET link.
2. Host a page that navigates to that link with your address.
3. Deliver it and check the objective.

## Vulnerable Pattern

```ts
if (req.method === 'GET' && address) account.address = address;
```

## Fixed Implementation

```ts
if (req.method === 'POST' && verifyCsrf(req)) account.address = req.body.address;
```

## Remediation Checklist

- Never change state on GET.
- Require an anti-CSRF token bound to the session.
- Confirm address changes by email.
