# Can one file be both an image and code?

## Root Cause & Classification

- **CWE:** CWE-434 (Unrestricted Upload of File with Dangerous Type)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Magic bytes prove only how a file starts.

## Verification Walkthrough

1. Learn the signature requirement.
2. Combine signature and command.
3. Pick an executed suffix.

## Vulnerable Pattern

```ts
if (buf.startsWith('GIF89a')) save(name + '.' + suffix);
```

## Fixed Implementation

```ts
const image = await reencode(buf);
save(randomUUID() + '.gif', image);
```

## Remediation Checklist

- Re-encode images.
- Fix the extension server-side.
- Serve uploads from a non-executing origin.
