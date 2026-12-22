# Save a preference, change something else?

## Root Cause & Classification

- **CWE:** CWE-943 (Improper Neutralization in Data Query Logic)
- **OWASP Reference:** OWASP A05:2025 Injection

Client keys beginning with `$` are executed as update operators.

## Verification Walkthrough

1. Store the value you want in a preference.
2. Rename it over `plan`.
3. Export.

## Vulnerable Pattern

```ts
db.users.update({ _id }, req.body);
```

## Fixed Implementation

```ts
db.users.update({ _id }, { $set: pick(req.body, ALLOWED) });
```

## Remediation Checklist

- Never pass client documents to update.
- Reject keys starting with $.
