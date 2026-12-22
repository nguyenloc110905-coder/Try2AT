# Where does the sandbox leak?

## Root Cause & Classification

- **CWE:** CWE-1336 (Server-Side Template Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

The sandbox hides one name while another object still offers the data.

## Verification Walkthrough

1. Walk the object graph with key listings.
2. Call the lookup helper.

## Vulnerable Pattern

```ts
scope.report.meta.owner = workspace;
```

## Fixed Implementation

```ts
scope.report = { total, currency };
```

## Remediation Checklist

- Expose copies of plain data.
- Deny by default.
