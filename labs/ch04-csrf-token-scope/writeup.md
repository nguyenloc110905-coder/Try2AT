# Will someone else's CSRF token work?

## Root Cause & Classification

- **CWE:** CWE-352 (Cross-Site Request Forgery)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Tokens are kept in one global pool and only checked for existence, so a token from the attacker account authorises the victim request.

## Verification Walkthrough

1. Read the token from your own wallet page.
2. Build a form that posts a transfer to `you` with that token.
3. Deliver it and check the objective.

## Vulnerable Pattern

```ts
if (!tokens.delete(data.csrf)) reject();
```

## Fixed Implementation

```ts
if (!safeEqual(data.csrf, hmac(sessionSecret, req.session.id))) reject();
```

## Remediation Checklist

- Bind each token to the session.
- Add SameSite=Lax or Strict cookies as a second layer.
