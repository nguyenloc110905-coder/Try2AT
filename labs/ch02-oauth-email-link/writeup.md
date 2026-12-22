# Same email, same person?

## Root Cause & Classification

- **CWE:** CWE-287 (Improper Authentication)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

Matching on an unverified claim lets anyone become the owner of that address.

## Verification Walkthrough

1. Read the team page for the owner address.
2. Register that address at the provider.
3. Exchange the token at the shop.

## Vulnerable Pattern

```ts
const user = users.findByEmail(claims.email);
```

## Fixed Implementation

```ts
const user = users.findByIdentity(claims.iss, claims.sub);
```

## Remediation Checklist

- Key accounts on issuer and subject.
- Require email_verified before linking.
