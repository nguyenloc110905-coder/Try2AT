# What is XXE?

## Root Cause & Classification

- **CWE:** CWE-611 (Improper Restriction of XML External Entity Reference)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

The parser resolves SYSTEM entities declared by the uploader.

## Verification Walkthrough

1. Import a normal document.
2. Declare an entity for `file:///srv/import/config.ini`.
3. Reference it inside `<name>`.

## Vulnerable Pattern

```ts
parseXml(upload, { loadExternalEntities: true });
```

## Fixed Implementation

```ts
if (/<!DOCTYPE/i.test(upload)) reject();
parseXml(upload, { loadExternalEntities: false });
```

## Remediation Checklist

- Reject DOCTYPE declarations.
- Run import workers without access to secrets.
