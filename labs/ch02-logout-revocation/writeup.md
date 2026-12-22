# Signed out, but are you really gone?

## Root Cause & Classification

- **CWE:** CWE-613 (Insufficient Session Expiration)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

Sign-out deletes the access token only, so the refresh token keeps minting new ones.

## Verification Walkthrough

1. Read the kiosk log.
2. Exchange the manager refresh token.
3. Call the report with the new access token.

## Vulnerable Pattern

```ts
accessTokens.delete(token);
```

## Fixed Implementation

```ts
revokeFamily(session.id); // access and refresh tokens
```

## Remediation Checklist

- Revoke refresh tokens on sign-out.
- Never log tokens.
