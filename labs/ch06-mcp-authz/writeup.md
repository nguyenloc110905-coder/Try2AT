# Hidden from the list, but still readable?

## Root Cause & Classification

- **CWE:** CWE-862 (Missing Authorization)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Only the listing is filtered.

## Verification Walkthrough

1. List resources.
2. Swap the team in the URI and read it.

## Vulnerable Pattern

```ts
return docs[uri];
```

## Fixed Implementation

```ts
if (teamOf(uri) !== session.team) throw forbidden();
```

## Remediation Checklist

- Authorise every method.
- Do not treat discovery filtering as security.
