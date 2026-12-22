# What is a UNION attack?

## Root Cause & Classification

- **CWE:** CWE-89 (SQL Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

The search term is concatenated into a LIKE clause, allowing a second SELECT to be appended.

## Verification Walkthrough

1. Confirm three columns come back.
2. Read `sql` from `sqlite_master` with `' UNION SELECT name, sql, 1 FROM sqlite_master --`.
3. Union `label, value, 1` from `service_keys`.

## Vulnerable Pattern

```ts
"SELECT title, author, pages FROM reports WHERE title LIKE '%" + q + "%'";
```

## Fixed Implementation

```ts
db.prepare('SELECT title, author, pages FROM reports WHERE title LIKE ?').all('%' + q + '%');
```

## Remediation Checklist

- Bind parameters.
- Keep secrets out of databases the reporting role can read.
