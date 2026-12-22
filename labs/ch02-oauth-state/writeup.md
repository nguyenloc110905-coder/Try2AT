# What is the OAuth state parameter for?

## Root Cause & Classification

- **CWE:** CWE-352 (Cross-Site Request Forgery)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

The callback links whatever identity the code names to whoever is signed in.

## Verification Walkthrough

1. Get a code for your identity and do not spend it.
2. Make the victim open the callback with that code.
3. Sign in with your identity.

## Vulnerable Pattern

```ts
link(session.user, exchange(req.query.code));
```

## Fixed Implementation

```ts
if (req.query.state !== session.oauthState) return res.sendStatus(403);
```

## Remediation Checklist

- Require an unguessable state bound to the session.
- Use PKCE.
- Confirm account linking explicitly.
