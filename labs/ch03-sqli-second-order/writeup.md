# Stored safely, but reused safely?

## Root Cause & Classification

- **CWE:** CWE-89 (Second-order SQL Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

Values read from the database are treated as trusted and concatenated into another query.

## Verification Walkthrough

1. Sign up with a quote and watch the export fail.
2. Learn the tables with a UNION on `sqlite_master`.
3. Read `ledger_keys`.

## Vulnerable Pattern

```ts
"... WHERE owner = '" + user.name + "'";
```

## Fixed Implementation

```ts
db.prepare('... WHERE owner_id = ?').all(user.id);
```

## Remediation Checklist

- Bind every value, including stored ones.
- Reference rows by id, not by free text.
