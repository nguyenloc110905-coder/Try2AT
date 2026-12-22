# Can a config file run a command?

## Root Cause & Classification

- **CWE:** CWE-502 (Deserialization of Untrusted Data)
- **OWASP Reference:** OWASP A08:2025 Software or Data Integrity Failures

A full loader is used on untrusted input.

## Verification Walkthrough

1. Trigger the unknown-tag error.
2. Use `!env`.

## Vulnerable Pattern

```ts
load(document, { schema: FULL });
```

## Fixed Implementation

```ts
load(document, { schema: CORE });
```

## Remediation Checklist

- Use the safe schema.
- Keep secrets out of the parser process.
