# Can you run code without adding any?

## Root Cause & Classification

- **CWE:** CWE-502 (Deserialization of Untrusted Data)
- **OWASP Reference:** OWASP A08:2025 Software or Data Integrity Failures

Type information from the client selects behaviour.

## Verification Walkthrough

1. Read the class reference.
2. Work backwards from the class that reads files.
3. Queue the nested chain.

## Vulnerable Pattern

```ts
const job = revive(JSON.parse(body));
```

## Fixed Implementation

```ts
const job = PrintJobSchema.parse(body); // data only
```

## Remediation Checklist

- Never revive arbitrary classes.
- Allowlist one shape per endpoint.
