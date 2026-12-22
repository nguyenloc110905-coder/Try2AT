# Can an email subject do math?

## Root Cause & Classification

- **CWE:** CWE-1336 (Server-Side Template Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

User text is template source.

## Verification Walkthrough

1. Try `{{ 7*7 }}`.
2. List with `{{ this }}`.
3. Read the key.

## Vulnerable Pattern

```ts
render(req.body.subject, context);
```

## Fixed Implementation

```ts
render(FIXED_TEMPLATE, { subject: req.body.subject });
```

## Remediation Checklist

- Pass user input as data.
