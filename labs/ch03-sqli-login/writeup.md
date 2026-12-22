# Can you log in without a password?

## Root Cause & Classification

- **CWE:** CWE-89 (SQL Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

Username and password are interpolated into the authentication predicate.

## Verification Walkthrough

1. Sign in as `clerk`.
2. Send `supervisor' --` as the username with any password.
3. Read `vaultNote`.

## Vulnerable Pattern

```ts
"SELECT * FROM staff WHERE username = '" + username + "' AND password = '" + password + "'";
```

## Fixed Implementation

```ts
const row = db.prepare('SELECT * FROM staff WHERE username = ?').get(username);
if (!row || !verifyHash(password, row.passwordHash)) return res.status(401).end();
```

## Remediation Checklist

- Bind parameters.
- Store password hashes and compare them in application code.
