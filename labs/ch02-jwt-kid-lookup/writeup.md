# Where can a key ID point?

## Root Cause & Classification

- **CWE:** CWE-22 / CWE-347 (Key selection by path)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

The caller chooses which file becomes the HMAC key, including files whose content is public.

## Verification Walkthrough

1. Read the `kid` in your token.
2. Download a public asset.
3. Sign an admin token with it and point `kid` at it.

## Vulnerable Pattern

```ts
const key = readFileSync(join(KEY_DIR, header.kid));
```

## Fixed Implementation

```ts
const key = KEYS.get(header.kid); // fixed allowlist
```

## Remediation Checklist

- Look up key ids in a fixed table.
- Do not serve anything from a path derived from the token.
