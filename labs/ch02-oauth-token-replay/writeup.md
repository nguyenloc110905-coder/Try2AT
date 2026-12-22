# Will another app's token work here?

## Root Cause & Classification

- **CWE:** CWE-1270 (Token Audience Not Verified)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

The shop accepts any token whose client id merely contains its brand.

## Verification Walkthrough

1. Register a client containing `northwind`.
2. Collect the victim token with `scope=openid profile`.
3. Replay it at the mobile session endpoint.

## Vulnerable Pattern

```ts
if (!grant.clientId.includes('northwind')) reject();
```

## Fixed Implementation

```ts
if (grant.audience !== 'northwind-web') reject();
```

## Remediation Checklist

- Compare the audience exactly.
- Accept ID tokens issued to your client, not arbitrary access tokens.
