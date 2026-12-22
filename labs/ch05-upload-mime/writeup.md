# What if Content-Type lies?

## Root Cause & Classification

- **CWE:** CWE-434 (Unrestricted Upload of File with Dangerous Type)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The declared type is checked, the extension that controls execution is not.

## Verification Walkthrough

1. Upload a picture.
2. Upload a `.sh` file declaring `image/png`.
3. Open it.

## Vulnerable Pattern

```ts
if (!file.mimetype.startsWith('image/')) reject();
```

## Fixed Implementation

```ts
const type = sniff(file.buffer);
const name = randomName() + extensionFor(type);
```

## Remediation Checklist

- Derive type and extension from content.
- Never execute files from upload folders.
