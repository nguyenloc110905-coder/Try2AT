# Can a file name pick where it lives?

## Root Cause & Classification

- **CWE:** CWE-434 (Unrestricted Upload of File with Dangerous Type)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The upload name is joined into the storage path.

## Verification Walkthrough

1. See the stored path.
2. Traverse to the template.
3. Preview.

## Vulnerable Pattern

```ts
save(join(UPLOADS, file.originalname));
```

## Fixed Implementation

```ts
save(join(UPLOADS, randomUUID()));
```

## Remediation Checklist

- Never use client names as paths.
- Keep templates read-only.
