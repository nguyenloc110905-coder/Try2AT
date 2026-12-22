# Who does that reset token belong to?

## Root Cause & Classification

- **CWE:** CWE-640 (Weak Password Recovery Mechanism)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

The token is validated but the account is taken from the request body.

## Verification Walkthrough

1. Request a reset for `alice`.
2. Submit the token with `username: "manager"`.
3. Sign in as `manager`.

## Vulnerable Pattern

```ts
if (token === issued) passwords[req.body.username] = req.body.newPassword;
```

## Fixed Implementation

```ts
const owner = resetTokens.consume(hash(req.body.token));
if (owner) setPassword(owner.userId, req.body.newPassword);
```

## Remediation Checklist

- Bind each token to one user id on the server.
- Expire tokens quickly and allow one use.
