# What is SQL injection?

## Root Cause & Classification

- **CWE:** CWE-89 (SQL Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

The category value is concatenated into the SQL text, so it can change the WHERE clause.

## Verification Walkthrough

1. Request `/api/catalog?category=coffee`.
2. Send `x' OR 1=1 --` as the category.
3. Read the note of the unreleased item.

## Vulnerable Pattern

```ts
const sql = "SELECT name FROM items WHERE category = '" + category + "' AND released = 1";
```

## Fixed Implementation

```ts
db.prepare('SELECT name FROM items WHERE category = ? AND released = 1').all(category);
```

## Remediation Checklist

- Bind every value as a parameter.
- Never return database error messages to callers.
