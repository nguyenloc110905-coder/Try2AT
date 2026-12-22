# Is it enough for the Referer to contain the name?

## Root Cause & Classification

- **CWE:** CWE-352 (Cross-Site Request Forgery)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

A substring test accepts any URL that merely mentions the application host, including in an attacker query string.

## Verification Walkthrough

1. Experiment with the Referer header on your own account.
2. Reload your page with the app host in its query and set `referrer` to `unsafe-url`.
3. Auto-submit the form and check the objective.

## Vulnerable Pattern

```ts
if (!referer.includes('app.northwind.example')) reject();
```

## Fixed Implementation

```ts
if (new URL(req.headers.origin).origin !== APP_ORIGIN || !verifyCsrf(req)) reject();
```

## Remediation Checklist

- Use CSRF tokens.
- Compare parsed origins exactly.
