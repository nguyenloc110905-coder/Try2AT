# Which extension did the blocklist forget?

## Root Cause & Classification

- **CWE:** CWE-434 (Unrestricted Upload of File with Dangerous Type)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

The blocklist and the execution configuration disagree.

## Verification Walkthrough

1. Read the handler list.
2. Upload with another suffix.
3. Open it.

## Vulnerable Pattern

```ts
if (name.endsWith('.sh')) reject();
```

## Fixed Implementation

```ts
if (!/\.(pdf|txt)$/i.test(name)) reject();
```

## Remediation Checklist

- Use an allowlist.
- Disable script handlers on upload folders.
